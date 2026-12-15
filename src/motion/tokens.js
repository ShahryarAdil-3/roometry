// Shared motion language: architectural ease-out, small distances, no bounce.
// Every helper returns an empty prop bag for reduced motion so callers never
// register an entrance animation when the OS asks for stillness.
export const EASE_OUT = [0.22, 1, 0.36, 1]
export const VIEWPORT_ONCE = { once: true, amount: 0.2 }

export const revealOnScroll = (reduceMotion, { y = 18, duration = 0.55, delay = 0 } = {}) => (
  reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y },
        whileInView: { opacity: 1, y: 0 },
        viewport: VIEWPORT_ONCE,
        transition: { duration, delay, ease: EASE_OUT },
      }
)
