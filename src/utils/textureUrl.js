import { isLocalTextureUrl } from './materialLibrary'

// Legacy helper: only bundled, same-origin texture paths are supported now.
export const isSupportedTextureUrl = isLocalTextureUrl
