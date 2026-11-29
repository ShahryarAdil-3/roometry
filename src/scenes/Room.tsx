import { useEffect, useMemo, Suspense } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { DEFAULT_ROOM_DIMENSIONS, useActiveRoom, useSceneStore } from '../store/useSceneStore'
import type { RoomDoor, RoomWindow, WallKey } from '../store/useSceneStore'
import FurnitureModel from '../components/canvas/3d/FurnitureModels'
import { isSupportedTextureUrl } from '../utils/textureUrl'
import { buildWallPieces } from '../utils/wallOpenings'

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
    width?: number
    depth?: number
    height?: number
    floorColor?: string
    floorTexture?: string
    wallColor?: string
    wallTexture?: string
    ceilingColor?: string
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
    roomWindow: RoomWindow
    frameColor: string
}

function WindowGlazing({ wall, roomWidth, roomDepth, roomWindow, frameColor }: WindowGlazingProps) {
    const horizontal = wall === 'north' || wall === 'south'
    const wallZ = wall === 'north' ? -roomDepth / 2 : roomDepth / 2
    const wallX = wall === 'west' ? -roomWidth / 2 : roomWidth / 2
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
    color,
    textureUrl,
    doors,
    windows,
}: WallWithOpeningsProps) {
    const horizontal = wall === 'north' || wall === 'south'
    const axisSpan = horizontal ? roomWidth : roomDepth
    const wallZ = wall === 'north' ? -roomDepth / 2 : roomDepth / 2
    const wallX = wall === 'west' ? -roomWidth / 2 : roomWidth / 2
    const rotation = wallRotation(wall)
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
                <Surface
                    key={`${wall}-piece-${index}`}
                    size={[piece.width, piece.height]}
                    position={horizontal ? [piece.x, piece.y, wallZ] : [wallX, piece.y, piece.x]}
                    rotation={rotation}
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
                    roomWindow={roomWindow}
                    frameColor={frameColor}
                />
            ))}
        </>
    )
}

export default function Room({
    width,
    depth,
    height,
    floorColor,
    floorTexture,
    wallColor,
    wallTexture,
    ceilingColor,
    onFurniturePointerDown,
    onFloorPointerMove,
    onFloorPointerDown,
}: RoomProps) {
    const activeRoom = useActiveRoom()
    const room = activeRoom ?? DEFAULT_ROOM_DIMENSIONS
    const floor = useSceneStore((state) => state.floor)
    const ceiling = useSceneStore((state) => state.ceiling)
    const walls = useSceneStore((state) => state.walls)
    const furniture = useSceneStore((state) => state.furniture)

    const resolvedWidth = width ?? room.width
    const resolvedDepth = depth ?? room.depth
    const resolvedHeight = height ?? room.height
    const resolvedFloorColor = floorColor ?? floor.color
    const resolvedWallColor = wallColor ?? walls.north.color
    const resolvedCeilingColor = ceilingColor ?? ceiling.color
    const resolvedFloorTexture = floorTexture ?? floor.textureUrl
    const resolvedWallTexture = wallTexture ?? walls.north.textureUrl
    const doors = activeRoom?.doors ?? []
    const windows = activeRoom?.windows ?? []
    const roomFurniture = furniture.filter((item) => item.roomId === activeRoom?.id)

    return (
        <group>
            <Surface
                size={[resolvedWidth, resolvedDepth]}
                position={[0, 0, 0]}
                rotation={[-Math.PI / 2, 0, 0]}
                color={resolvedFloorColor}
                textureUrl={resolvedFloorTexture}
                repeat={[3, 3]}
                onPointerMove={onFloorPointerMove}
                onPointerDown={onFloorPointerDown}
            />

            <Surface
                size={[resolvedWidth, resolvedDepth]}
                position={[0, resolvedHeight, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                color={resolvedCeilingColor}
            />

            {walls.north.visible && (
                <WallWithOpenings
                    wall="north"
                    roomWidth={resolvedWidth}
                    roomDepth={resolvedDepth}
                    roomHeight={resolvedHeight}
                    color={wallColor ?? walls.north.color ?? resolvedWallColor}
                    textureUrl={wallTexture ?? walls.north.textureUrl ?? resolvedWallTexture}
                    doors={doors}
                    windows={windows}
                />
            )}
            {walls.south.visible && (
                <WallWithOpenings
                    wall="south"
                    roomWidth={resolvedWidth}
                    roomDepth={resolvedDepth}
                    roomHeight={resolvedHeight}
                    color={wallColor ?? walls.south.color ?? resolvedWallColor}
                    textureUrl={wallTexture ?? walls.south.textureUrl ?? resolvedWallTexture}
                    doors={doors}
                    windows={windows}
                />
            )}
            {walls.west.visible && (
                <WallWithOpenings
                    wall="west"
                    roomWidth={resolvedWidth}
                    roomDepth={resolvedDepth}
                    roomHeight={resolvedHeight}
                    color={wallColor ?? walls.west.color ?? resolvedWallColor}
                    textureUrl={wallTexture ?? walls.west.textureUrl ?? resolvedWallTexture}
                    doors={doors}
                    windows={windows}
                />
            )}
            {walls.east.visible && (
                <WallWithOpenings
                    wall="east"
                    roomWidth={resolvedWidth}
                    roomDepth={resolvedDepth}
                    roomHeight={resolvedHeight}
                    color={wallColor ?? walls.east.color ?? resolvedWallColor}
                    textureUrl={wallTexture ?? walls.east.textureUrl ?? resolvedWallTexture}
                    doors={doors}
                    windows={windows}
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
                        onPointerDown={(event) => {
                            event.stopPropagation()
                            onFurniturePointerDown?.(item.id)
                        }}
                    >
                        <FurnitureModel
                            type={item.type}
                            color={item.material?.color ?? item.color ?? '#808080'}
                        />
                    </group>
                </Suspense>
            ))}
        </group>
    )
}