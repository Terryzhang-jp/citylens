'use client'

import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet'
import L from 'leaflet'
import type { DbReading } from '@/types/database'

// 导入 Leaflet CSS
import 'leaflet/dist/leaflet.css'

// 自定义标记图标 - 简洁风格
const createIcon = (isSelected: boolean) => {
  const size = isSelected ? 20 : 14
  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        background: ${isSelected ? '#000' : '#666'};
        border: 2px solid #fff;
        border-radius: 50%;
        box-shadow: 0 1px 4px rgba(0,0,0,0.3);
        transition: all 0.15s ease;
      "></div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

interface MapViewProps {
  readings: DbReading[]
  selectedId?: string
  onMarkerClick: (reading: DbReading) => void
}

// 自动调整地图视野
function MapBoundsHandler({ readings }: { readings: DbReading[] }) {
  const map = useMap()

  useEffect(() => {
    if (readings.length === 0) return

    if (readings.length === 1) {
      map.setView([readings[0].latitude!, readings[0].longitude!], 14)
      return
    }

    const bounds = L.latLngBounds(
      readings.map((r) => [r.latitude!, r.longitude!] as [number, number])
    )
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 })
  }, [map, readings])

  return null
}

// 选中时平移
function SelectedHandler({ reading }: { reading: DbReading | undefined }) {
  const map = useMap()

  useEffect(() => {
    if (reading?.latitude && reading?.longitude) {
      map.panTo([reading.latitude, reading.longitude], { animate: true })
    }
  }, [map, reading])

  return null
}

export default function MapView({
  readings,
  selectedId,
  onMarkerClick,
}: MapViewProps) {
  const center = useMemo(() => {
    if (readings.length === 0) {
      return [35.6762, 139.6503] as [number, number]
    }
    const sumLat = readings.reduce((sum, r) => sum + (r.latitude || 0), 0)
    const sumLng = readings.reduce((sum, r) => sum + (r.longitude || 0), 0)
    return [sumLat / readings.length, sumLng / readings.length] as [number, number]
  }, [readings])

  const selectedReading = readings.find((r) => r.id === selectedId)

  return (
    <MapContainer
      center={center}
      zoom={13}
      className="w-full h-full"
      zoomControl={false}
      attributionControl={false}
    >
      {/* 灰度地图瓦片 - CartoDB Positron */}
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
      />

      <MapBoundsHandler readings={readings} />
      <SelectedHandler reading={selectedReading} />

      {readings.map((reading) => (
        <Marker
          key={reading.id}
          position={[reading.latitude!, reading.longitude!]}
          icon={createIcon(reading.id === selectedId)}
          eventHandlers={{
            click: () => onMarkerClick(reading),
          }}
        />
      ))}
    </MapContainer>
  )
}
