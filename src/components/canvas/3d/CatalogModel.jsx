import ImportedModel from './ImportedModel'

// Catalog models reuse the uploaded-model parser/cache and centered unit-bounds
// contract. The outer placement scale already equals [width,height,depth], so
// the model fills exactly the dimensions the placement UI reports.
export default function CatalogModel({ entry }) {
  if (!entry?.url) {
    return <ImportedModel url={undefined} />
  }
  const yaw = Number.isFinite(entry.yaw) ? entry.yaw : 0
  const body = <ImportedModel url={entry.url} />
  if (!yaw) return <group name="catalog-model">{body}</group>
  return (
    <group name="catalog-model" rotation={[0, yaw * Math.PI / 180, 0]}>
      {body}
    </group>
  )
}
