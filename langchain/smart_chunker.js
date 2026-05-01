/**
 * smart_chunker.js
 * 
 * This is the code used inside the n8n LangChain Code node.
 * It performs rule-based smart chunking + one LLM call (Gemini) 
 * for a document-level summary stored in metadata.
 *
 * Inputs (via n8n):
 *   - $input.item.json.data or .text  → raw document text
 *   - $('Set File ID').item.json      → file_id, file_title
 *   - ai_languageModel (port)         → Google Gemini Chat Model
 *
 * Output per chunk:
 *   { content, chunk, chunk_size, metadata: { file_id, file_title, doc_summary } }
 */

const text = ($input.item.json?.data || $input.item.json?.text || '').trim();
if (!text) throw new Error('No document found');

const llm = await this.getInputConnectionData('ai_languageModel', 0);
const { PromptTemplate } = require('@langchain/core/prompts');

const MAX_CHUNK = 3500;
const MIN_CHUNK = 600;
const OVERLAP = 200;

// ── Rule-based smart chunking (zero LLM calls) ──────────────────────────────
function smartChunk(text, maxSize, minSize, overlap) {
  const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim());
  const chunks = [];
  let current = '';

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if (current.length + trimmed.length + 2 > maxSize && current.length >= minSize) {
      chunks.push(current.trim());
      current = current.slice(-overlap) + '\n\n' + trimmed;
    } else if (trimmed.length > maxSize) {
      if (current.trim()) { chunks.push(current.trim()); current = ''; }
      const sentences = trimmed.match(/[^.!?\n]+[.!?\n]+|[^.!?\n]+$/g) || [trimmed];
      for (const s of sentences) {
        if (current.length + s.length > maxSize && current.length >= minSize) {
          chunks.push(current.trim());
          current = current.slice(-overlap) + ' ' + s.trim();
        } else {
          current += (current ? ' ' : '') + s.trim();
        }
      }
    } else {
      current += (current ? '\n\n' : '') + trimmed;
    }
  }
  if (current.trim().length > 50) chunks.push(current.trim());

  // Merge tiny chunks
  const merged = [];
  for (const c of chunks) {
    if (c.length < minSize && merged.length > 0 && merged[merged.length - 1].length + c.length <= maxSize) {
      merged[merged.length - 1] += '\n\n' + c;
    } else {
      merged.push(c);
    }
  }
  return merged;
}

const textChunks = smartChunk(text, MAX_CHUNK, MIN_CHUNK, OVERLAP);

// ── One LLM call → document-level summary (stored in metadata only) ─────────
let docSummary = '';
try {
  const summaryPrompt = PromptTemplate.fromTemplate(
    'Write a 2-3 sentence summary of what this document is about. ' +
    'Include the document type, main subject, and key themes. Be concise.\n\n' +
    'Document (first 8000 chars):\n{doc}'
  );
  const chain = summaryPrompt.pipe(llm);
  const response = await chain.invoke({ doc: text.slice(0, 8000) });
  docSummary = (response.content || response.text || '').trim();
} catch (e) {
  console.log('Summary call failed, proceeding without:', e.message);
}

// ── Build output ─────────────────────────────────────────────────────────────
const fileTitle = $('Set File ID').item.json.file_title;
const fileId    = $('Set File ID').item.json.file_id;

const returnData = textChunks.map((content, i) => ({
  json: {
    content,
    chunk: i + 1,
    chunk_size: content.length,
    metadata: {
      file_id: fileId,
      file_title: fileTitle,
      doc_summary: docSummary
    }
  }
}));

console.log(`Created ${returnData.length} chunks from ${text.length} chars`);
return returnData;
