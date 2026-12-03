import { useEffect, useMemo, Suspense } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { useSceneStore } from '../store/useSceneStore'
import type { FloorPlanRoom, RoomDoor, RoomWindow, WallKey } from '../store/useSceneStore'
import FurnitureModel from '../components/canvas/3d/FurnitureModels'
import ImportedModel from '../components/canvas/3d/ImportedModel'
import { isSupportedTextureUrl } from '../utils/textureUrl'
import { buildWallPieces } from '../utils/wallOpenings'
import {
    getPolygonBounds,
    getPolygonSignedArea,
    isAxisAlignedRectangle,
    type Point2D,
} from '../utils/roomGeometry'
import { getRoomPolygon } from '../store/useSceneStore'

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

interface WallWithOpeningsProps {
    wall: WallKey
    roomWidth: number
    roomDepth: number
    roomHeight: number
    wallThickness: number
    color: string
    textureUrl?: string
    doors: RoomDoor[]
    windows: RoomWindow[]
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

interface WallPieceProps {
    size: [number, number, number]
    position: [number, number, number]
    color: string
    textureUrl?: string
    repeat?: [number, number]
}

function WallPiece({ size, position, color, textureUrl, repeat = [1, 1] }: WallPieceProps) {
    const map = usePreparedTexture(textureUrl, repeat)

    return (
        <mesh position={position} receiveShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial color={color} map={map} roughness={0.65} metalness={0.05} />
        </mesh>
    )
}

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

const wallRotation = (wall: WallKey): [number, number, number] =>
    wall === 'north'
        ? [0, 0, 0]
        : wall === 'south'
            ? [0, Math.PI, 0]
            : wall === 'west'
                ? [0, Math.PI / 2, 0]
                : [0, -Math.PI / 2, 0]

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

interface WindowGlazingProps {
    wall: WallKey
    roomWidth: number
    roomDepth: number
    wallThickness: number
    roomWindow: RoomWindow
    frameColor: string
}

function WindowGlazing({
    wall,
    roomWidth,
    roomDepth,
    wallThickness,
    roomWindow,
    frameColor,
}: WindowGlazingProps) {
    const horizontal = wall === 'north' || wall === 'south'
    const midPlane = wallThickness / 2
    const wallZ = wall === 'north'
        ? -roomDepth / 2 + WALL_INSET + midPlane
        : roomDepth / 2 - WALL_INSET - midPlane
    const wallX = wall === 'west'
        ? -roomWidth / 2 + WALL_INSET + midPlane
        : roomWidth / 2 - WALL_INSET - midPlane
    const rotation = wallRotation(wall)
    const place = (along: number, y: number): [number, number, number] =>
        horizontal ? [along, y, wallZ] : [wallX, y, along]

    const innerWidth = Math.max(0.05, roomWindow.width - FRAME_THICKNESS * 2)
    const innerHeight = Math.max(0.05, roomWindow.height - FRAME_THICKNESS * 2)
    const centerY = roomWindow.sill + roomWindow.height / 2
    const left = roomWindow.offset - roomWindow.width / 2 + FRAME_THICKNESS / 2
    const right = roomWindow.offset + roomWindow.width / 2 - FRAME_THICKNESS / 2
    const bottom = roomWindow.sill + FRAME_THICKNESS / 2
    const top = roomWindow.sill + roomWindow.height - FRAME_THICKNESS / 2

    const frames: { size: [number, number]; position: [number, number, number] }[] = [
        { size: [roomWindow.width, FRAME_THICKNESS], position: place(roomWindow.offset, top) },
        { size: [roomWindow.width, FRAME_THICKNESS], position: place(roomWindow.offset, bottom) },
        { size: [FRAME_THICKNESS, innerHeight], position: place(left, centerY) },
        { size: [FRAME_THICKNESS, innerHeight], position: place(right, centerY) },
    ]

    return (
        <>
            <Panel
                size={[innerWidth, innerHeight]}
                position={place(roomWindow.offset, centerY)}
                rotation={rotation}
                color={GLASS_COLOR}
                opacity={0.32}
            />
            {frames.map((frame, index) => (
                <Panel
                    key={index}
                    size={frame.size}
                    position={frame.position}
                    rotation={rotation}
                    color={frameColor}
                />
            ))}
        </>
    )
}

function WallWithOpenings({
    wall,
    roomWidth,
    roomDepth,
    roomHeight,
    wallThickness,
    color,
    textureUrl,
    doors,
    windows,
}: WallWithOpeningsProps) {
    const horizontal = wall === 'north' || wall === 'south'
    const axisSpan = horizontal ? roomWidth : roomDepth
    const thickness = clampWallThickness(wallThickness)
    // Boxes grow inward from the room boundary, so the footprint (and the
    // shared plane with a neighbouring room) stays exactly where the old
    // planes were.
    const outerZ = wall === 'north'
        ? -roomDepth / 2 + WALL_INSET
        : roomDepth / 2 - WALL_INSET
    const centerZ = wall === 'north' ? outerZ + thickness / 2 : outerZ - thickness / 2
    const outerX = wall === 'west'
        ? -roomWidth / 2 + WALL_INSET
        : roomWidth / 2 - WALL_INSET
    const centerX = wall === 'west' ? outerX + thickness / 2 : outerX - thickness / 2
    const wallDoors = doors.filter((door) => door.wall === wall)
    const wallWindows = windows.filter((roomWindow) => roomWindow.wall === wall)
    const pieces = buildWallPieces(axisSpan, roomHeight, [
        ...wallDoors.map((door) => ({
            offset: door.offset,
            width: door.width,
            bottom: 0,
            top: Math.min(door.height, roomHeight),
        })),
        ...wallWindows.map((roomWindow) => ({
            offset: roomWindow.offset,
            width: roomWindow.width,
            bottom: roomWindow.sill,
            top: roomWindow.sill + roomWindow.height,
        })),
    ])
    const frameColor = shadeColor(color, 0.8)

    return (
        <>
            {pieces.map((piece, index) => (
                <WallPiece
                    key={`${wall}-piece-${index}`}
                    size={horizontal
                        ? [piece.width, piece.height, thickness]
                        : [thickness, piece.height, piece.width]}
                    position={horizontal
                        ? [piece.x, piece.y, centerZ]
                        : [centerX, piece.y, piece.x]}
                    color={color}
                    textureUrl={textureUrl}
                    repeat={[Math.max(0.4, piece.width * 0.25), Math.max(0.3, piece.height * 0.5)]}
                />
            ))}
            {wallWindows.map((roomWindow) => (
                <WindowGlazing
                    key={roomWindow.id}
                    wall={wall}
                    roomWidth={roomWidth}
                    roomDepth={roomDepth}
                    wallThickness={thickness}
                    roomWindow={roomWindow}
                    frameColor={frameColor}
                />
            ))}
        </>
    )
}

const WALL_DIRECTIONS: Record<WallKey, Point2D> = {
    north: [0, -1],
    south: [0, 1],
    east: [1, 0],
    west: [-1, 0],
}

interface PolygonEdge {
    index: number
    start: Point2D
    end: Point2D
    length: number
    ux: number
    uz: number
    /** Unit normal pointing into the room. */
    nx: number
    nz: number
    midX: number
    midZ: number
    wallKey: WallKey
}

const buildPolygonEdges = (polygon: Point2D[]): PolygonEdge[] => {
    const orientation = getPolygonSignedArea(polygon) >= 0 ? 1 : -1

    return polygon.map((start, index) => {
        const end = polygon[(index + 1) % polygon.length]
        const dx = end[0] - start[0]
        const dz = end[1] - start[1]
        const length = Math.hypot(dx, dz) || 1
        const ux = dx / length
        const uz = dz / length
        const nx = -uz * orientation
        const nz = ux * orientation
        const outwardX = -nx
        const outwardZ = -nz
        const wallKey: WallKey =
            Math.abs(outwardX) >= Math.abs(outwardZ)
                ? outwardX >= 0
                    ? 'east'
                    : 'west'
                : outwardZ >= 0
                    ? 'south'
                    : 'north'

        return {
            index,
            start,
            end,
            length,
            ux,
            uz,
            nx,
            nz,
            midX: (start[0] + end[0]) / 2,
            midZ: (start[1] + end[1]) / 2,
            wallKey,
        }
    })
}

const resolveOpeningEdge = (
    opening: RoomDoor | RoomWindow,
    edges: PolygonEdge[],
): PolygonEdge => {
    if (
        Number.isInteger(opening.edgeIndex) &&
        (opening.edgeIndex as number) >= 0 &&
        (opening.edgeIndex as number) < edges.length
    ) {
        return edges[opening.edgeIndex as number]
    }

    const direction = WALL_DIRECTIONS[opening.wall]
    let best = edges[0]
    let bestDot = Number.NEGATIVE_INFINITY
    for (const edge of edges) {
        const dot = -edge.nx * direction[0] + -edge.nz * direction[1]
        if (dot > bestDot) {
            bestDot = dot
            best = edge
        }
    }
    return best
}

const openingDistanceAlongEdge = (
    opening: RoomDoor | RoomWindow,
    edge: PolygonEdge,
    room: FloorPlanRoom,
) => {
    if (Number.isInteger(opening.edgeIndex)) {
        return opening.offset
    }

    const halfWidth = room.width / 2
    const halfDepth = room.depth / 2
    const point: Point2D =
        opening.wall === 'north'
            ? [opening.offset, -halfDepth]
            : opening.wall === 'south'
                ? [opening.offset, halfDepth]
                : opening.wall === 'west'
                    ? [-halfWidth, opening.offset]
                    : [halfWidth, opening.offset]

    return (point[0] - edge.midX) * edge.ux + (point[1] - edge.midZ) * edge.uz
}

const extendWallEnds = (
    pieces: ReturnType<typeof buildWallPieces>,
    length: number,
    extra: number,
) =>
    pieces.map((piece) => {
        const left = piece.x - piece.width / 2
        const right = piece.x + piece.width / 2
        const extendLeft = left <= -length / 2 + 1e-4
        const extendRight = right >= length / 2 - 1e-4
        if (!extendLeft && !extendRight) {
            return piece
        }

        const nextLeft = left - (extendLeft ? extra : 0)
        const nextRight = right + (extendRight ? extra : 0)
        return {
            ...piece,
            x: (nextLeft + nextRight) / 2,
            width: nextRight - nextLeft,
        }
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
    edge: PolygonEdge
    roomWindow: RoomWindow
    along: number
    wallThickness: number
    frameColor: string
}

function EdgeWindowGlazing({
    edge,
    roomWindow,
    along,
    wallThickness,
    frameColor,
}: EdgeWindowProps) {
    const rotationY = Math.atan2(-edge.uz, edge.ux)
    const planeOffset = WALL_INSET + wallThickness / 2
    const place = (offset: number, y: number): [number, number, number] => [
        edge.midX + edge.ux * offset + edge.nx * planeOffset,
        y,
        edge.midZ + edge.uz * offset + edge.nz * planeOffset,
    ]

    const innerWidth = Math.max(0.05, roomWindow.width - FRAME_THICKNESS * 2)
    const innerHeight = Math.max(0.05, roomWindow.height - FRAME_THICKNESS * 2)
    const centerY = roomWindow.sill + roomWindow.height / 2
    const left = along - roomWindow.width / 2 + FRAME_THICKNESS / 2
    const right = along + roomWindow.width / 2 - FRAME_THICKNESS / 2
    const bottom = roomWindow.sill + FRAME_THICKNESS / 2
    const top = roomWindow.sill + roomWindow.height - FRAME_THICKNESS / 2

    const frames: { size: [number, number]; position: [number, number, number] }[] = [
        { size: [roomWindow.width, FRAME_THICKNESS], position: place(along, top) },
        { size: [roomWindow.width, FRAME_THICKNESS], position: place(along, bottom) },
        { size: [FRAME_THICKNESS, innerHeight], position: place(left, centerY) },
        { size: [FRAME_THICKNESS, innerHeight], position: place(right, centerY) },
    ]

    return (
        <>
            <Panel
                size={[innerWidth, innerHeight]}
                position={place(along, centerY)}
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
    const edges = useMemo(() => buildPolygonEdges(polygon), [polygon])
    const thickness = clampWallThickness(room.wallThickness)

    return (
        <>
            {edges.map((edge) => {
                const material = walls[edge.wallKey]
                if (!material.visible || edge.length < 1e-4) {
                    return null
                }

                const wallDoors = room.doors.filter(
                    (door) => resolveOpeningEdge(door, edges).index === edge.index,
                )
                const wallWindows = room.windows.filter(
                    (roomWindow) => resolveOpeningEdge(roomWindow, edges).index === edge.index,
                )
                const pieces = extendWallEnds(
                    buildWallPieces(edge.length, room.height, [
                        ...wallDoors.map((door) => ({
                            offset: openingDistanceAlongEdge(door, edge, room),
                            width: door.width,
                            bottom: 0,
                            top: Math.min(door.height, room.height),
                        })),
                        ...wallWindows.map((roomWindow) => ({
                            offset: openingDistanceAlongEdge(roomWindow, edge, room),
                            width: roomWindow.width,
                            bottom: roomWindow.sill,
                            top: roomWindow.sill + roomWindow.height,
                        })),
                    ]),
                    edge.length,
                    thickness,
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
                        {wallWindows.map((roomWindow) => (
                            <EdgeWindowGlazing
                                key={roomWindow.id}
                                edge={edge}
                                roomWindow={roomWindow}
                                along={openingDistanceAlongEdge(roomWindow, edge, room)}
                                wallThickness={thickness}
                                frameColor={shadeColor(material.color, 0.8)}
                            />
                        ))}
                    </group>
                )
            })}
        </>
    )
}

interface PolygonWallPieceProps {
    edge: PolygonEdge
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

            {rectangular ? (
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
            )}

            {!rectangular && (
                <PolygonWalls polygon={localPolygon} room={room} walls={walls} />
            )}

            {rectangular && walls.north.visible && (
                <WallWithOpenings
                    wall="north"
                    roomWidth={room.width}
                    roomDepth={room.depth}
                    roomHeight={room.height}
                    wallThickness={room.wallThickness}
                    color={walls.north.color}
                    textureUrl={walls.north.textureUrl}
                    doors={room.doors}
                    windows={room.windows}
                />
            )}
            {rectangular && walls.south.visible && (
                <WallWithOpenings
                    wall="south"
                    roomWidth={room.width}
                    roomDepth={room.depth}
                    roomHeight={room.height}
                    wallThickness={room.wallThickness}
                    color={walls.south.color}
                    textureUrl={walls.south.textureUrl}
                    doors={room.doors}
                    windows={room.windows}
                />
            )}
            {rectangular && walls.west.visible && (
                <WallWithOpenings
                    wall="west"
                    roomWidth={room.width}
                    roomDepth={room.depth}
                    roomHeight={room.height}
                    wallThickness={room.wallThickness}
                    color={walls.west.color}
                    textureUrl={walls.west.textureUrl}
                    doors={room.doors}
                    windows={room.windows}
                />
            )}
            {rectangular && walls.east.visible && (
                <WallWithOpenings
                    wall="east"
                    roomWidth={room.width}
                    roomDepth={room.depth}
                    roomHeight={room.height}
                    wallThickness={room.wallThickness}
                    color={walls.east.color}
                    textureUrl={walls.east.textureUrl}
                    doors={room.doors}
                    windows={room.windows}
                />
            )}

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