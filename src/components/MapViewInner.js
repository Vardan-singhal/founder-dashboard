'use client';
import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = (color = '#3A2F6B', label = '') => L.divIcon({ className: '', html: `<div style="position:relative;width:28px;height:28px"><div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2px solid #fff;box-shadow:0 2px 6px rgba(35,29,69,.28)"></div><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font:700 11px system-ui;margin-top:-4px">${label}</div></div>`, iconSize: [28, 28], iconAnchor: [14, 28], popupAnchor: [0, -28] });
const dot = (color = '#7F9FD6') => L.divIcon({ className: '', html: `<div style="width:16px;height:16px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 0 4px ${color}44"></div>`, iconSize: [16, 16], iconAnchor: [8, 8] });

function Fit({ points, fitKey }) { const map = useMap(); useEffect(() => { if (points.length === 1) map.setView([points[0].lat, points[0].lng], Math.max(map.getZoom(), 15)); else if (points.length > 1) map.fitBounds(points.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 15 }); // eslint-disable-next-line react-hooks/exhaustive-deps
}, [fitKey]); return null; }
function Events({ onClick }) { useMapEvents({ click: (e) => onClick?.({ lat: e.latlng.lat, lng: e.latlng.lng }) }); return null; }
function Invalidate() { const map = useMap(); useEffect(() => { const t = setTimeout(() => map.invalidateSize(), 50); return () => clearTimeout(t); }, [map]); return null; }

export default function MapViewInner({ center = { lat: 18.5204, lng: 73.8567 }, zoom = 12, markers = [], polylines = [], circles = [], onClick, draggable, fit = true, fitKey, className = 'h-72', scrollWheelZoom = true }) {
  const pts = [...markers, ...(draggable ? [draggable] : []), ...polylines.flatMap((p) => p.points)].filter((p) => p && p.lat != null);
  return (
    <div className={`fo-map ${className}`}>
      <MapContainer center={[center.lat, center.lng]} zoom={zoom} scrollWheelZoom={scrollWheelZoom} className="h-full w-full" style={{ minHeight: 200 }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Invalidate />
        {onClick && <Events onClick={onClick} />}
        {fit && pts.length > 0 && <Fit points={pts} fitKey={fitKey ?? pts.length} />}
        {circles.map((c, i) => <Circle key={i} center={[c.lat, c.lng]} radius={c.radius} pathOptions={{ color: c.color || '#7F9FD6', fillOpacity: 0.08, weight: 1.5, dashArray: '4 4' }} />)}
        {polylines.map((p, i) => <Polyline key={i} positions={p.points.map((x) => [x.lat, x.lng])} pathOptions={{ color: p.color || '#7F9FD6', weight: p.weight || 4, opacity: 0.85, dashArray: p.dashed ? '6 8' : undefined }} />)}
        {markers.map((m) => <Marker key={m.id} position={[m.lat, m.lng]} icon={m.type === 'dot' ? dot(m.color) : pin(m.color, m.label)} eventHandlers={m.onClick ? { click: () => m.onClick(m) } : undefined}>{m.popup && <Popup>{m.popup}</Popup>}</Marker>)}
        {draggable && <Marker position={[draggable.lat, draggable.lng]} draggable icon={pin('#3A2F6B')} eventHandlers={{ dragend: (e) => { const ll = e.target.getLatLng(); draggable.onChange?.({ lat: ll.lat, lng: ll.lng }); } }}><Popup>Drag me to adjust the exact location</Popup></Marker>}
      </MapContainer>
    </div>
  );
}
