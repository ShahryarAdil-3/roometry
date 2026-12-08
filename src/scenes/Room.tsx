import { useEffect, useMemo, Suspense } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { getRoomPolygon, useSceneStore } from '../store/useSceneStore'
import type { FloorPlanRoom, RoomWindow, WallKey } from '../store/useSceneStore'
import FurnitureModel from '../components/canvas/3d/FurnitureModels'
import ImportedModel from '../components/canvas/3d/ImportedModel'
import { isSupportedTextureUrl } from '../utils/textureUrl'
import { buildWallPieces } from '../utils/wallOpenings'
import { buildRoomEdges, getOpeningGeometry, type RoomEdge, type OpeningRun } from '../utils/roomOpenings'
import {
    getPolygonBounds,
    isAxisAlignedRectangle,
    simplifyPolygon,
    type Point2D,
} from '../utils/roomGeometry'

const FALLBACK_TEXTURE =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII='

interface SurfaceProps {
    size: [number, number]
    position: [number, number, number]
    rotation: [number, number, number]
    color: string
    textureUrl?: string
    repeat?: [number, number]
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

const prepareTexture = (texture: THREE.Texture | null, repeat: [number, number]) => {
    if (!texture) {
        return null
    }

    const prepared = texture.clone()
    prepared.wrapS = THREE.RepeatWrapping
    prepared.wrapT = THREE.RepeatWrapping
    prepared.repeat.set(repeat[0], repeat[1])
    prepared.colorSpace = THREE.SRGBColorSpace
    prepared.needsUpdate = true

    return prepared
}

const usePreparedTexture = (textureUrl: string | undefined, repeat: [number, number]) => {
    const resolvedTextureUrl =
        typeof textureUrl === 'string' && isSupportedTextureUrl(textureUrl) ? textureUrl : null
    const loadedTexture = useTexture(resolvedTextureUrl ?? FALLBACK_TEXTURE)

    const repeatX = repeat[0]
    const repeatY = repeat[1]
    const map = useMemo(
        () => prepareTexture(resolvedTextureUrl ? loadedTexture : null, [repeatX, repeatY]),
        [loadedTexture, repeatX, repeatY, resolvedTextureUrl],
    )

    useEffect(() => () => {
        map?.dispose()
    }, [map])

    return map
}

function Surface({
    size,
    position,
    rotation,
    color,
    textureUrl,
    repeat = [1, 1],
    onPointerMove,
    onPointerDown,
}: SurfaceProps) {
    const map = usePreparedTexture(textureUrl, repeat)

    return (
        <mesh
            position={position}
            rotation={rotation}
            receiveShadow
            onPointerMove={onPointerMove}
            onPointerDown={onPointerDown}
        >
            <planeGeometry args={size} />
            <meshStandardMaterial color={color} map={map} side={THREE.DoubleSide} />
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
        <mesh position={position} rotation={rotation} receiveShadow={!transparent}>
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
    color: string
    textureUrl?: string
    repeat?: [number, number]
    onPointerMove?: (event: ThreeEvent<PointerEvent>) => void
    onPointerDown?: (event: ThreeEvent<PointerEvent>) => void
}

function PolygonSurface({
    vertices,
    y,
    color,
    textureUrl,
    repeat = [1, 1],
    onPointerMove,
    onPointerDown,
}: PolygonSurfaceProps) {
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
        return new THREE.ShapeGeometry(shape)
    }, [vertices])
    const map = usePreparedTexture(textureUrl, repeat)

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
            <meshStandardMaterial color={color} map={map} side={THREE.DoubleSide} />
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
            {frames.map((frame, index) => (
                <Panel
                    key={index}
                    size={frame.size}
                    position={frame.position}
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
    walls: Record<WallKey, { color: string; textureUrl?: string; visible: boolean }>
}

function PolygonWalls({ polygon, room, walls }: PolygonWallsProps) {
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
                return (
                    <group key={`edge-${edge.index}`}>
                        {pieces.map((piece, pieceIndex) => (
                            <PolygonWallPiece
                                key={`edge-${edge.index}-piece-${pieceIndex}`}
                                edge={edge}
                                piece={piece}
                                thickness={thickness}
                                color={material.color}
                                textureUrl={material.textureUrl}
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
                        frameColor={shadeColor(material.color, 0.8)}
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
    color: string
    textureUrl?: string
}

function PolygonWallPiece({ edge, piece, thickness, color, textureUrl }: PolygonWallPieceProps) {
    const map = usePreparedTexture(textureUrl, [
        Math.max(0.4, piece.width * 0.25),
        Math.max(0.3, piece.height * 0.5),
    ])
    const rotationY = Math.atan2(-edge.uz, edge.ux)
    const offset = WALL_INSET + thickness / 2

    return (
        <mesh
            position={[
                edge.midX + edge.ux * piece.x + edge.nx * offset,
                piece.y,
                edge.midZ + edge.uz * piece.x + edge.nz * offset,
            ]}
            rotation={[0, rotationY, 0]}
            receiveShadow
        >
            <boxGeometry args={[piece.width, piece.height, thickness]} />
            <meshStandardMaterial
                color={color}
                map={map}
                roughness={0.65}
                metalness={0.05}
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

    return (
        <group position={[polygonBounds.centerX, 0, polygonBounds.centerZ]}>
            {rectangular ? (
                <Surface
                    size={[room.width, room.depth]}
                    position={[0, 0, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    color={floor.color}
                    textureUrl={floor.textureUrl}
                    repeat={[3, 3]}
                    onPointerMove={interactive ? onFloorPointerMove : undefined}
                    onPointerDown={interactive ? onFloorPointerDown : undefined}
                />
            ) : (
                <PolygonSurface
                    vertices={localPolygon}
                    y={0}
                    color={floor.color}
                    textureUrl={floor.textureUrl}
                    repeat={[0.5, 0.5]}
                    onPointerMove={interactive ? onFloorPointerMove : undefined}
                    onPointerDown={interactive ? onFloorPointerDown : undefined}
                />
            )}

            {showCeiling && (rectangular ? (
                <Surface
                    size={[room.width, room.depth]}
                    position={[0, room.height, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    color={ceiling.color}
                    textureUrl={ceiling.textureUrl}
                    repeat={[3, 3]}
                />
            ) : (
                <PolygonSurface
                    vertices={localPolygon}
                    y={room.height}
                    color={ceiling.color}
                    textureUrl={ceiling.textureUrl}
                    repeat={[0.5, 0.5]}
                />
            ))}

            <PolygonWalls polygon={localPolygon} room={room} walls={walls} />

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
