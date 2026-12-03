import { analysePixels } from './floorPlanAnalyser.js'

self.onmessage = ({ data: { imageData, options } }) => {
  try {
    const analysis = analysePixels(imageData, options)
    self.postMessage({ analysis }, [analysis.walls.buffer])
  } catch (error) {
    self.postMessage({ error: error.message || 'Floor plan analysis failed.' })
  }
}
