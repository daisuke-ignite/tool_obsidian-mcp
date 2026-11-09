let pipeline: any = null
let pipelineLoading: Promise<any> | null = null

const MODEL_NAME = 'Xenova/multilingual-e5-small'
export const EMBEDDING_DIM = 384

async function loadPipeline() {
  if (pipeline) return pipeline
  if (pipelineLoading) return pipelineLoading

  pipelineLoading = (async () => {
    const { pipeline: createPipeline } = await import('@xenova/transformers')
    pipeline = await createPipeline('feature-extraction', MODEL_NAME, {
      quantized: true
    })
    console.log(`[vault-db] Embedding model loaded: ${MODEL_NAME}`)
    return pipeline
  })()

  return pipelineLoading
}

export async function generateEmbedding(text: string): Promise<Float32Array> {
  const pipe = await loadPipeline()
  // E5 models require "query: " or "passage: " prefix
  const input = `passage: ${text.slice(0, 512)}`
  const output = await pipe(input, { pooling: 'mean', normalize: true })
  return new Float32Array(output.data)
}

export async function generateQueryEmbedding(query: string): Promise<Float32Array> {
  const pipe = await loadPipeline()
  const input = `query: ${query}`
  const output = await pipe(input, { pooling: 'mean', normalize: true })
  return new Float32Array(output.data)
}

export function isEmbedderReady(): boolean {
  return pipeline !== null
}
