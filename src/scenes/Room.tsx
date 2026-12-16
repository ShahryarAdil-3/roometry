import { useEffect, useMemo, Suspense } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { getRoomPolygon, useSceneStore } from '../store/useSceneStore'
import type { FloorPlanRoom, RoomWindow, WallKey } from '../store/useSceneStore'
import FurnitureModel from '../components/canvas/3d/FurnitureModels'
import ImportedModel from '../components/canvas/3d/ImportedModel'
import CatalogModel from '../components/canvas/3d/CatalogModel'
import { useAssetCatalog } from '../hooks/useAssetCatalog'
import { applyPhysicalUvs, usePbrMaps } from './PbrMaterial'
import { physicalUv } from '../utils/materialLibrary'
import { buildWallPieces } from '../utils/wallOpenings'
import { buildRoomEdges, getOpeningGeometry, type RoomEdge, type OpeningRun } from '../utils/roomOpenings'
import {
    getPolygonBounds,
    isAxisAlignedRectangle,
    simplifyPolygon,
    type Point2D,
} from '../utils/roomGeometry'

type SurfaceMaterial = {
    color?: string
    textureUrl?: string
    materialId?: string
    textureScale?: number
    textureRotation?: number
    roughness?: number
    metalness?: number
}

type CatalogEntry = {
    id?: string
    albedo?: string
    roughnessMap?: string
    normalMap?: string
    tileSize?: [number, number]
    roughness?: number
    metalness?: number
}

const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
const numberOr = (value: unknown, fallback: number) => finite(value) ? value as number : fallback

const tileSettings = (material: SurfaceMaterial | undefined, entry: CatalogEntry | undefined, fallbackRoughness: number, fallbackMetalness: number) => {
    const tile = Array.isArray(entry?.tileSize) && entry!.tileSize!.length === 2 && entry!.tileSize!.every((value) => finite(value) && value > 0)
        ? entry!.tileSize! : [1, 1] as [number, number]
    return {
        tile,
        scale: finite(material?.textureScale) && (material!.textureScale as number) > 0 ? material!.textureScale as number : 1,
        rotation: finite(material?.textureRotation) ? material!.textureRotation as number : 0,
        roughness: numberOr(material?.roughness, finite(entry?.roughness) ? entry!.roughness as number : fallbackRoughness),
        metalness: numberOr(material?.metalness, finite(entry?.metalness) ? entry!.metalness as number : fallbackMetalness),
        color: typeof material?.color === 'string' ? material.color : '#ffffff',
    }
}

interface SurfaceProps {
    size: [number, number]
    position: [number, number, number]
    rotation: [number, number, number]
    material: SurfaceMaterial
    entry?: CatalogEntry
    onPointerMove?: (event: ThreeEvent<PointerEvent>) => void
    onPointerDown?: (event: ThreeEvent<PointerEvent>) => void
}

interface PanelProps {
    size: [number, number]
    position: [number, number, number]
    rotation: [number, number, number]
    color: string
    opacity?: number
}

interface RoomProps {
    room: FloorPlanRoom
    interactive?: boolean
    showCeiling?: boolean
    onFurniturePointerDown?: (furnitureId: string) => void
    onFloorPointerMove?: (event: ThreeEvent<PointerEvent>) => void
    onFloorPointerDown?: (event: ThreeEvent<PointerEvent>) => void
}

// Plane UVs are computed from local metres, so tiling density is shared by
// surfaces of different sizes instead of a fixed 3x3 repeat.
function Surface({
    size,
    position,
    rotation,
    material,
    entry,
    onPointerMove,
    onPointerDown,
}: SurfaceProps) {
    const maps = usePbrMaps(material, entry)
    const settings = tileSettings(material, entry, 0.9, 0.02)
    const width = size[0]
    const height = size[1]
    const geometry = useMemo(() => {
        const next = new THREE.PlaneGeometry(width, height)
        applyPhysicalUvs(next, (x, y) =>
            physicalUv(x + width / 2, y + height / 2, settings.tile, settings.scale, settings.rotation))
        return next
    }, [width, height, settings.tile, settings.scale, settings.rotation])

    useEffect(() => () => geometry.dispose(), [geometry])

    return (
        <mesh
            geometry={geometry}
            position={position}
            rotation={rotation}
            receiveShadow
            onPointerMove={onPointerMove}
            onPointerDown={onPointerDown}
        >
            <meshStandardMaterial
                color={settings.color}
                map={maps.map ?? undefined}
                roughnessMap={maps.roughnessMap ?? undefined}
                normalMap={maps.normalMap ?? undefined}
                roughness={settings.roughness}
                metalness={settings.metalness}
                side={THREE.DoubleSide}
            />
        </mesh>
    )
}

const FRAME_THICKNESS = 0.07
const GLASS_COLOR = '#9ec9dd'
const MIN_WALL_THICKNESS = 0.06
const MAX_WALL_THICKNESS = 0.4
// Adjacent rooms share a boundary plane, so each room draws its walls a few
// millimetres inside its own footprint to keep the coplanar surfaces from
// z-fighting.
const WALL_INSET = 0.004

const clampWallThickness = (value: number | undefined) =>
    Math.min(MAX_WALL_THICKNESS, Math.max(MIN_WALL_THICKNESS, value ?? 0.12))

const shadeColor = (color: string, factor: number) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
        return '#c9c2b4'
    }

    const value = parseInt(color.slice(1), 16)
    const red = Math.round(((value >> 16) & 0xff) * factor)
    const green = Math.round(((value >> 8) & 0xff) * factor)
    const blue = Math.round((value & 0xff) * factor)

    return `#${((red << 16) | (green << 8) | blue).toString(16).padStart(6, '0')}`
}

function Panel({ size, position, rotation, color, opacity = 1 }: PanelProps) {
    const transparent = opacity < 1

    return (
        <mesh
            position={position}
            rotation={rotation}
            receiveShadow={!transparent}
            // Glass stays transparent to sunlight; opaque frames block it.
            castShadow={!transparent}
        >
            <planeGeometry args={size} />
            <meshStandardMaterial
                color={color}
                transparent={transparent}
                opacity={opacity}
                roughness={transparent ? 0.08 : 0.65}
                metalness={transparent ? 0.2 : 0.05}
                side={THREE.DoubleSide}
            />
        </mesh>
    )
}

const extendWallEnds = (
    pieces: ReturnType<typeof buildWallPieces>,
    length: number,
    startExtra: number,
    endExtra: number,
) =>
    pieces.map((piece) => {
        const left = piece.x - piece.width / 2
        const right = piece.x + piece.width / 2
        const nextLeft = left - (left <= -length / 2 + 1e-4 ? startExtra : 0)
        const nextRight = right + (right >= length / 2 - 1e-4 ? endExtra : 0)
        return { ...piece, x: (nextLeft + nextRight) / 2, width: nextRight - nextLeft }
    })

interface PolygonSurfaceProps {
    vertices: Point2D[]
    y: number
    material: SurfaceMaterial
    entry?: CatalogEntry
    onPointerMove?: (event: ThreeEvent<PointerEvent>) => void
    onPointerDown?: (event: ThreeEvent<PointerEvent>) => void
}

function PolygonSurface({
    vertices,
    y,
    material,
    entry,
    onPointerMove,
    onPointerDown,
}: PolygonSurfaceProps) {
    const maps = usePbrMaps(material, entry)
    const settings = tileSettings(material, entry, 0.9, 0.02)
    const geometry = useMemo(() => {
        const shape = new THREE.Shape()
        vertices.forEach(([x, z], index) => {
            if (index === 0) {
                shape.moveTo(x, -z)
            } else {
                shape.lineTo(x, -z)
            }
        })
        shape.closePath()
        const next = new THREE.ShapeGeometry(shape)
        // Physical UVs stay clipped to the actual polygon outline by the shape
        // geometry itself; concave notches never receive floor texture.
        applyPhysicalUvs(next, (x, yLocal) =>
            physicalUv(x, yLocal, settings.tile, settings.scale, settings.rotation))
        return next
    }, [vertices, settings.tile, settings.scale, settings.rotation])

    useEffect(() => () => geometry.dispose(), [geometry])

    return (
        <mesh
            geometry={geometry}
            position={[0, y, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
            onPointerMove={onPointerMove}
            onPointerDown={onPointerDown}
        >
            <meshStandardMaterial
                color={settings.color}
                map={maps.map ?? undefined}
                roughnessMap={maps.roughnessMap ?? undefined}
                normalMap={maps.normalMap ?? undefined}
                roughness={settings.roughness}
                metalness={settings.metalness}
                side={THREE.DoubleSide}
            />
        </mesh>
    )
}

// Invisible to the orbit camera (no colour or depth writes in the main pass)
// but still rendered into shadow maps, so daylight only enters through real
// wall, door and window openings.
function RoofShadowBlocker({ vertices, y }: { vertices: Point2D[]; y: number }) {
    const geometry = useMemo(() => {
        const shape = new THREE.Shape()
        vertices.forEach(([x, z], index) => {
            if (index === 0) shape.moveTo(x, -z)
            else shape.lineTo(x, -z)
        })
        shape.closePath()
        return new THREE.ShapeGeometry(shape)
    }, [vertices])

    useEffect(() => () => geometry.dispose(), [geometry])

    return (
        <mesh
            name="roof-shadow-blocker"
            geometry={geometry}
            position={[0, y + 0.002, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow={false}
        >
            <meshBasicMaterial colorWrite={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
    )
}

interface EdgeWindowProps {
    run: OpeningRun
    roomWindow: RoomWindow
    wallThickness: number
    frameColor: string
}

function EdgeWindowGlazing({ run, roomWindow, wallThickness, frameColor }: EdgeWindowProps) {
    const { edge, start, end, width } = run
    const ux = (end[0] - start[0]) / width
    const uz = (end[1] - start[1]) / width
    const rotationY = Math.atan2(-uz, ux)
    const planeOffset = WALL_INSET + wallThickness / 2
    const place = (offset: number, y: number): [number, number, number] => [
        (start[0] + end[0]) / 2 + ux * offset + edge.nx * planeOffset,
        y,
        (start[1] + end[1]) / 2 + uz * offset + edge.nz * planeOffset,
    ]

    const frame = Math.min(FRAME_THICKNESS, width / 2, roomWindow.height / 2)
    const innerWidth = Math.max(0, width - frame * 2)
    const innerHeight = Math.max(0, roomWindow.height - frame * 2)
    const centerY = roomWindow.sill + roomWindow.height / 2
    const left = -width / 2 + frame / 2
    const right = width / 2 - frame / 2
    const bottom = roomWindow.sill + frame / 2
    const top = roomWindow.sill + roomWindow.height - frame / 2

    const frames: { size: [number, number]; position: [number, number, number] }[] = [
        { size: [width, frame], position: place(0, top) },
        { size: [width, frame], position: place(0, bottom) },
        { size: [frame, innerHeight], position: place(left, centerY) },
        { size: [frame, innerHeight], position: place(right, centerY) },
    ]

    return (
        <>
            <Panel
                size={[innerWidth, innerHeight]}
                position={place(0, centerY)}
                rotation={[0, rotationY, 0]}
                color={GLASS_COLOR}
                opacity={0.32}
            />
            {frames.map((frameItem, index) => (
                <Panel
                    key={index}
                    size={frameItem.size}
                    position={frameItem.position}
                    rotation={[0, rotationY, 0]}
                    color={frameColor}
                />
            ))}
        </>
    )
}

interface PolygonWallsProps {
    polygon: Point2D[]
    room: FloorPlanRoom
    walls: Record<WallKey, SurfaceMaterial & { visible: boolean }>
    catalogById: Map<string, CatalogEntry>
}

function PolygonWalls({ polygon, room, walls, catalogById }: PolygonWallsProps) {
    const edges = useMemo(() => buildRoomEdges(polygon), [polygon])
    const doors = useMemo(() => room.doors.map((opening) => ({
        opening, bottom: 0, ...getOpeningGeometry(opening, polygon, edges),
    })), [room.doors, polygon, edges])
    const windows = useMemo(() => room.windows.map((opening) => ({
        opening, bottom: opening.sill, ...getOpeningGeometry(opening, polygon, edges),
    })), [room.windows, polygon, edges])
    const thickness = clampWallThickness(room.wallThickness)
    const rectangularOutline = isAxisAlignedRectangle(simplifyPolygon(polygon))

    return (
        <>
            {edges.map((edge, index) => {
                const material = walls[edge.wallKey]
                if (!material.visible || edge.length < 1e-4) {
                    return null
                }
                const cutouts = [...doors, ...windows].flatMap(({ opening, segments, bottom }) =>
                    segments.filter((segment) => segment.edge.index === edge.index).map((segment) => ({
                        offset: segment.offset,
                        width: segment.width,
                        bottom,
                        top: bottom + opening.height,
                    })),
                )
                // Editing-only vertices must not grow a wall end into a neighbouring cutout.
                const cornerExtra = (neighbour: RoomEdge) => rectangularOutline ||
                    edge.ux * neighbour.ux + edge.uz * neighbour.uz > 1 - 1e-7 ? 0 : thickness
                const pieces = extendWallEnds(
                    buildWallPieces(edge.length, room.height, cutouts),
                    edge.length,
                    cornerExtra(edges[(index + edges.length - 1) % edges.length]),
                    cornerExtra(edges[(index + 1) % edges.length]),
                )
                const entry = material.materialId ? catalogById.get(material.materialId) : undefined
                return (
                    <group key={`edge-${edge.index}`}>
                        {pieces.map((piece, pieceIndex) => (
                            <PolygonWallPiece
                                key={`edge-${edge.index}-piece-${pieceIndex}`}
                                edge={edge}
                                piece={piece}
                                thickness={thickness}
                                material={material}
                                entry={entry}
                            />
                        ))}
                    </group>
                )
            })}
            {windows.flatMap(({ opening, runs }) => runs.map((run, index) => {
                const material = walls[run.edge.wallKey]
                return material.visible ? (
                    <EdgeWindowGlazing
                        key={`${opening.id}-${index}`}
                        run={run}
                        roomWindow={opening}
                        wallThickness={thickness}
                        frameColor={shadeColor(material.color ?? '#ece7de', 0.8)}
                    />
                ) : null
            }))}
        </>
    )
}

interface PolygonWallPieceProps {
    edge: RoomEdge
    piece: ReturnType<typeof buildWallPieces>[number]
    thickness: number
    material: SurfaceMaterial
    entry?: CatalogEntry
}

function PolygonWallPiece({ edge, piece, thickness, material, entry }: PolygonWallPieceProps) {
    const maps = usePbrMaps(material, entry)
    const settings = tileSettings(material, entry, 0.65, 0.05)
    const geometry = useMemo(() => {
        const next = new THREE.BoxGeometry(piece.width, piece.height, thickness)
        // Box faces reuse their own local plane in metres; side faces use the
        // wall thickness so edges do not stretch across the whole wall.
        applyPhysicalUvs(next, (x, y, z, nx, ny, nz) => {
            if (Math.abs(nz) >= Math.abs(nx) && Math.abs(nz) >= Math.abs(ny)) {
                return physicalUv(x + piece.width / 2, y + piece.height / 2, settings.tile, settings.scale, settings.rotation)
            }
            if (Math.abs(ny) >= Math.abs(nx)) {
                return physicalUv(x + piece.width / 2, z + thickness / 2, settings.tile, settings.scale, settings.rotation)
            }
            return physicalUv(z + thickness / 2, y + piece.height / 2, settings.tile, settings.scale, settings.rotation)
        })
        return next
    }, [piece.width, piece.height, thickness, settings.tile, settings.scale, settings.rotation])

    useEffect(() => () => geometry.dispose(), [geometry])

    const rotationY = Math.atan2(-edge.uz, edge.ux)
    const offset = WALL_INSET + thickness / 2

    return (
        <mesh
            geometry={geometry}
            position={[
                edge.midX + edge.ux * piece.x + edge.nx * offset,
                piece.y,
                edge.midZ + edge.uz * piece.x + edge.nz * offset,
            ]}
            rotation={[0, rotationY, 0]}
            castShadow
            receiveShadow
        >
            <meshStandardMaterial
                color={settings.color}
                map={maps.map ?? undefined}
                roughnessMap={maps.roughnessMap ?? undefined}
                normalMap={maps.normalMap ?? undefined}
                roughness={settings.roughness}
                metalness={settings.metalness}
            />
        </mesh>
    )
}

export default function Room({
    room,
    interactive = false,
    showCeiling = true,
    onFurniturePointerDown,
    onFloorPointerMove,
    onFloorPointerDown,
}: RoomProps) {
    const floor = useSceneStore((state) => state.floor)
    const ceiling = useSceneStore((state) => state.ceiling)
    const walls = useSceneStore((state) => state.walls)
    const furniture = useSceneStore((state) => state.furniture)
    const importedModels = useSceneStore((state) => state.importedModels)
    const lightingEnabled = useSceneStore((state) => Boolean(state.lighting?.enabled))

    const roomFurniture = furniture.filter((item) => item.roomId === room.id)
    const modelUrlById = new Map(importedModels.map((model) => [model.id, model.url]))
    const polygon = useMemo(() => getRoomPolygon(room), [room])
    const polygonBounds = useMemo(() => getPolygonBounds(polygon), [polygon])
    const localPolygon = useMemo(
        () =>
            polygon.map(
                ([x, z]) =>
                    [x - polygonBounds.centerX, z - polygonBounds.centerZ] as Point2D,
            ),
        [polygon, polygonBounds.centerX, polygonBounds.centerZ],
    )
    const rectangular = useMemo(() => isAxisAlignedRectangle(polygon), [polygon])

    const usesMaterials = Boolean(floor.materialId || ceiling.materialId || Object.values(walls).some((wall) => wall.materialId))
    const { items: rawMaterialItems } = useAssetCatalog('materials', usesMaterials)
    const materialItems = rawMaterialItems as CatalogEntry[]
    const catalogById = useMemo(
        () => new Map<string, CatalogEntry>(materialItems.map((item) => [String(item.id), item])),
        [materialItems],
    )
    const usesFurniture = roomFurniture.some((item) => item.catalogId && !item.modelId)
    const { items: rawFurnitureItems } = useAssetCatalog('furniture', usesFurniture)
    const furnitureItems = rawFurnitureItems as Array<{ id: string; url?: string; yaw?: number }>
    const furnitureById = useMemo(
        () => new Map<string, { id: string; url?: string; yaw?: number }>(furnitureItems.map((item) => [item.id, item])),
        [furnitureItems],
    )

    const floorEntry = floor.materialId ? catalogById.get(floor.materialId) : undefined
    const ceilingEntry = ceiling.materialId ? catalogById.get(ceiling.materialId) : undefined

    return (
        <group position={[polygonBounds.centerX, 0, polygonBounds.centerZ]}>
            {rectangular ? (
                <Surface
                    size={[room.width, room.depth]}
                    position={[0, 0, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    material={floor}
                    entry={floorEntry}
                    onPointerMove={interactive ? onFloorPointerMove : undefined}
                    onPointerDown={interactive ? onFloorPointerDown : undefined}
                />
            ) : (
                <PolygonSurface
                    vertices={localPolygon}
                    y={0}
                    material={floor}
                    entry={floorEntry}
                    onPointerMove={interactive ? onFloorPointerMove : undefined}
                    onPointerDown={interactive ? onFloorPointerDown : undefined}
                />
            )}

            {showCeiling && (rectangular ? (
                <Surface
                    size={[room.width, room.depth]}
                    position={[0, room.height, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    material={ceiling}
                    entry={ceilingEntry}
                />
            ) : (
                <PolygonSurface
                    vertices={localPolygon}
                    y={room.height}
                    material={ceiling}
                    entry={ceilingEntry}
                />
            ))}

            {lightingEnabled && (
                <RoofShadowBlocker vertices={localPolygon} y={room.height} />
            )}

            <PolygonWalls polygon={localPolygon} room={room} walls={walls} catalogById={catalogById} />

            {roomFurniture.map((item) => (
                <Suspense key={item.id} fallback={null}>
                    <group
                        position={item.position}
                        rotation={item.rotation}
                        scale={item.scale}
                        castShadow
                        receiveShadow
                        onPointerDown={interactive
                            ? (event) => {
                                event.stopPropagation()
                                onFurniturePointerDown?.(item.id)
                            }
                            : undefined}
                    >
                        {item.modelId ? (
                            <ImportedModel url={modelUrlById.get(item.modelId)} />
                        ) : item.catalogId ? (
                            <CatalogModel entry={furnitureById.get(item.catalogId)} />
                        ) : (
                            <FurnitureModel
                                type={item.type}
                                color={item.material?.color ?? item.color ?? '#808080'}
                            />
                        )}
                    </group>
                </Suspense>
            ))}
        </group>
    )
}
