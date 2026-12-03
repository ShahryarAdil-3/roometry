const GUEST_PROJECTS_KEY = 'roometry_guest_rooms'

const validateProjects = (projects) => {
  if (!Array.isArray(projects)) throw new Error('Saved guest projects must be a list. Existing browser data has not been changed.')
  const ids = new Set()
  for (const project of projects) {
    if (!project || typeof project !== 'object' || Array.isArray(project) ||
      typeof project.id !== 'string' || !project.id.trim() || ids.has(project.id) ||
      (project.name !== undefined && typeof project.name !== 'string')) {
      throw new Error('Saved guest projects contain an invalid or duplicate project. Existing browser data has not been changed.')
    }
    ids.add(project.id)
  }
  return projects
}

export const readGuestProjects = () => {
  let raw
  try { raw = window.localStorage.getItem(GUEST_PROJECTS_KEY) }
  catch { throw new Error('Guest projects could not be read. Allow browser storage and try again.') }
  if (raw === null) return []
  let projects
  try { projects = JSON.parse(raw) }
  catch { throw new Error('Saved guest projects contain malformed JSON. Existing browser data has not been changed; recover or export it before saving again.') }
  return validateProjects(projects)
}

export const writeGuestProjects = (projects) => {
  validateProjects(projects)
  let serialized
  try { serialized = JSON.stringify(projects) }
  catch { throw new Error('Guest projects could not be serialized. Nothing was saved.') }
  try {
    // One atomic browser operation, never removeItem followed by setItem.
    window.localStorage.setItem(GUEST_PROJECTS_KEY, serialized)
  } catch (error) {
    if (error?.name === 'QuotaExceededError' || error?.code === 22 || error?.code === 1014) {
      throw new Error('Browser storage is full (quota exceeded). Nothing was saved. Remove unused imported models or free browser storage, then retry.')
    }
    throw new Error('Guest projects could not be saved. Browser storage is unavailable; allow storage and retry. Nothing was saved.')
  }
  return projects
}

export const upsertGuestProject = (project) => {
  validateProjects([project])
  const latest = readGuestProjects()
  const index = latest.findIndex((entry) => entry.id === project.id)
  if (index < 0) latest.unshift(project)
  else latest[index] = project
  writeGuestProjects(latest)
  return project
}

export const renameGuestProject = (id, name) => {
  if (typeof name !== 'string' || !name.trim()) throw new Error('Enter a project name before renaming.')
  const latest = readGuestProjects()
  const index = latest.findIndex((entry) => entry.id === id)
  if (index < 0) throw new Error('This guest project no longer exists. Refresh the project list.')
  const updated = { ...latest[index], name: name.trim(), updatedAt: new Date().toISOString() }
  latest[index] = updated
  writeGuestProjects(latest)
  return updated
}

export const deleteGuestProject = (id) => {
  const latest = readGuestProjects().filter((entry) => entry.id !== id)
  writeGuestProjects(latest)
  return latest
}
