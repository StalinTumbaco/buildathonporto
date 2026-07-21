"use client";

import { useMemo, useRef } from "react";
import L from "leaflet";
import { FeatureGroup, MapContainer, TileLayer } from "react-leaflet";
import { EditControl } from "react-leaflet-draw";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";

export type FieldGeoJson = {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: { type: "Polygon"; coordinates: number[][][] };
};

type FieldMapProps = {
  onPolygonChange: (geojson: FieldGeoJson) => void;
};

export default function FieldMap({ onPolygonChange }: FieldMapProps) {
  const featureGroupRef = useRef<L.FeatureGroup>(null);
  const center = useMemo(() => [-1.0546, -80.4547] as L.LatLngExpression, []);

  function handleCreated(event: L.DrawEvents.Created) {
    // `Created` admite otros tipos de capa; el control sólo expone polígonos,
    // pero mantenemos el guard para que TypeScript y futuros cambios sean seguros.
    if (!(event.layer instanceof L.Polygon)) return;
    const group = featureGroupRef.current;
    if (!group) return;
    group.clearLayers();
    group.addLayer(event.layer);
    onPolygonChange(event.layer.toGeoJSON() as FieldGeoJson);
  }

  function handleDeleted() {
    onPolygonChange({
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [] },
    });
  }

  return (
    <MapContainer center={center} zoom={13} scrollWheelZoom className="h-full min-h-[390px] w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FeatureGroup ref={featureGroupRef}>
        <EditControl
          position="topright"
          onCreated={handleCreated}
          onDeleted={handleDeleted}
          draw={{
            rectangle: false,
            circle: false,
            circlemarker: false,
            marker: false,
            polyline: false,
            polygon: { allowIntersection: false, showArea: true },
          }}
        />
      </FeatureGroup>
    </MapContainer>
  );
}
