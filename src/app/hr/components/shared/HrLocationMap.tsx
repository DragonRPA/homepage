"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface HrLocationMapProps {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  interactive?: boolean;
  onSelectCoords?: (lat: number, lng: number) => void;
  userCoords?: { lat: number; lng: number } | null;
  heightClass?: string;
}

function createPinIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: "hr-map-pin-icon",
    html: `<span style="display:block;width:14px;height:14px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function getZoomForRadius(radiusMeters: number): number {
  if (radiusMeters <= 120) return 17;
  if (radiusMeters <= 350) return 16;
  if (radiusMeters <= 800) return 15;
  if (radiusMeters <= 2000) return 14;
  return 13;
}

export function HrLocationMap({
  latitude,
  longitude,
  radiusMeters = 0,
  interactive = false,
  onSelectCoords,
  userCoords = null,
  heightClass = "h-[260px]",
}: HrLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const onSelectRef = useRef(onSelectCoords);
  onSelectRef.current = onSelectCoords;

  const validLat = Number.isFinite(latitude) ? latitude : 37.3943;
  const validLng = Number.isFinite(longitude) ? longitude : 126.9568;
  const validRadius =
    Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : 0;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [validLat, validLng],
      zoom: getZoomForRadius(validRadius || 300),
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([validLat, validLng], {
      icon: createPinIcon("#2563EB"),
      draggable: interactive,
    }).addTo(map);

    if (interactive) {
      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onSelectRef.current?.(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6))
        );
      });
      map.on("click", (ev: L.LeafletMouseEvent) => {
        onSelectRef.current?.(
          Number(ev.latlng.lat.toFixed(6)),
          Number(ev.latlng.lng.toFixed(6))
        );
      });
    }

    let circle: L.Circle | null = null;
    if (validRadius > 0) {
      circle = L.circle([validLat, validLng], {
        radius: validRadius,
        color: "#2563EB",
        weight: 1.5,
        fillColor: "#2563EB",
        fillOpacity: 0.14,
      }).addTo(map);
    }

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      userMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const nextLatLng: L.LatLngExpression = [validLat, validLng];
    marker.setLatLng(nextLatLng);

    if (validRadius > 0) {
      if (circleRef.current) {
        circleRef.current.setLatLng(nextLatLng);
        circleRef.current.setRadius(validRadius);
      } else {
        circleRef.current = L.circle(nextLatLng, {
          radius: validRadius,
          color: "#2563EB",
          weight: 1.5,
          fillColor: "#2563EB",
          fillOpacity: 0.14,
        }).addTo(map);
      }
    } else if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }

    if (userCoords && Number.isFinite(userCoords.lat) && Number.isFinite(userCoords.lng)) {
      const userPos: L.LatLngExpression = [userCoords.lat, userCoords.lng];
      if (userMarkerRef.current) {
        userMarkerRef.current.setLatLng(userPos);
      } else {
        userMarkerRef.current = L.marker(userPos, {
          icon: createPinIcon("#DC2626"),
        }).addTo(map);
      }
      const bounds = L.latLngBounds([nextLatLng, userPos]);
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 17 });
    } else {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      map.setView(nextLatLng, getZoomForRadius(validRadius || 300), {
        animate: false,
      });
    }
  }, [validLat, validLng, validRadius, userCoords]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded border border-[var(--hr-border,var(--hr-line))] overflow-hidden z-0`}
    />
  );
}

export default HrLocationMap;
