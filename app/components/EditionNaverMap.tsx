import { useEffect, useRef, useState } from 'react';
import type { MapItem } from '../api/demo';
import { loadNaverMaps, MapLoadError, onAuthFailure, type MapProblem, type NaverMaps } from '../map/naverSdk';

export type Point = { lat: number; lng: number };
type Layer = { maps: NaverMaps; map: NaverMaps };
type Props = {
  items: MapItem[]; near: Point | null; selected: number;
  onSelect: (i: number) => void; onProblem: (problem: MapProblem) => void;
};

// Keep the SDK's own logo, scale and attribution clear. Neither a second
// geocoder nor an address search is needed for venues with known coordinates.
export function EditionNaverMap({items,near,selected,onSelect,onProblem}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState<Layer | null>(null);
  const markers = useRef<{node: HTMLButtonElement; marker: NaverMaps}[]>([]);
  const pick = useRef(onSelect);
  pick.current = onSelect;

  useEffect(() => {
    let active = true;
    let map: NaverMaps;
    let pending: ResizeObserver | undefined;

    const fail = (reason: MapProblem) => {
      if (active) onProblem(reason);
      active = false;
    };
    const unsubscribe = onAuthFailure(() => fail('auth-failed'));
    if (active) loadNaverMaps().then(maps => {
      const box = container.current;
      if (!active || !box) return;
      // Loading the SDK can outlast a tab switch. Never construct the
      // provider map in an element that has lost its layout box.
      function mount() {
        if (!active || !box || !box.clientWidth || !box.clientHeight || map) return;
        pending?.disconnect();
        try {
          map = new maps.Map(box, {
            center: new maps.LatLng(37.545, 127.05), zoom: 14,
            draggable:true, pinchZoom:true, scrollWheel:false, zoomControl:true,
            zoomControlOptions:{position:maps.Position.TOP_RIGHT, style:maps.ZoomControlStyle?.SMALL},
            logoControl:true, scaleControl:true,
          });
          if (active) setLayer({maps,map});
        } catch { fail('load-failed'); }
      }
      pending = new ResizeObserver(mount);
      pending.observe(box);
      mount();
    }).catch(error => fail(error instanceof MapLoadError ? error.problem : 'load-failed'));
    return () => {
      active = false;
      pending?.disconnect();
      unsubscribe();
      try { map?.destroy?.(); } catch { /* NAVER may have already detached it on auth failure. */ }
    };
  }, [onProblem]);

  useEffect(() => {
    if (!layer) return;
    const {maps,map} = layer;
    const host = container.current?.parentElement;
    if (!host) return;
    let observer: ResizeObserver | undefined;
    const onMap: NaverMaps[] = [];
    const events: NaverMaps[] = [];
    try {
      const points = items.map(({venue}) => new maps.LatLng(venue.latitude,venue.longitude));
      markers.current = items.map(({venue}, i) => {
        const node = document.createElement('button');
        node.className = 'ed-nav-pin';
        node.type = 'button';
        node.textContent = String(i + 1);
        node.title = venue.name;
        node.setAttribute('aria-label', (i + 1) + '번 ' + venue.name + ' 보기');
        node.addEventListener('click', () => pick.current(i));
        const marker = new maps.Marker({map, position:points[i], title:venue.name,
          icon:{content:node, size:new maps.Size(40,40), anchor:new maps.Point(20,40)}});
        onMap.push(marker);
        events.push(maps.Event.addListener(marker, 'click', () => pick.current(i)));
        return {node, marker};
      });
      if (near) {
        const me = new maps.LatLng(near.lat, near.lng);
        points.push(me);
        // Symmetric bounds keep the user's position in the middle, even if
        // the closest stores all lie on one side of the neighbourhood.
        for (const {venue} of items) points.push(new maps.LatLng(
          2 * near.lat - venue.latitude, 2 * near.lng - venue.longitude));
        onMap.push(new maps.Marker({map,position:me,clickable:false,zIndex:90,
          icon:{content:'<span class="ed-me" role="img" aria-label="내 위치"></span>',size:new maps.Size(18,18),anchor:new maps.Point(9,9)}}));
      }
      const fit = () => {
        if (points.length === 1) {
          map.setCenter(points[0]);
          map.setZoom(near ? 13 : 16);
        } else if (points.length > 1) {
          const bounds = new maps.LatLngBounds(points[0],points[0]);
          points.forEach(point => bounds.extend(point));
          map.fitBounds(bounds,{top:48,right:42,bottom:28,left:26});
        }
      };
      fit();
      let width = host.clientWidth, height = host.clientHeight;
      observer = new ResizeObserver(() => {
        if (width === host.clientWidth && height === host.clientHeight) return;
        width = host.clientWidth; height = host.clientHeight;
        if (!width || !height) return;
        try { map.setSize(new maps.Size(width,height)); fit(); }
        catch { onProblem('load-failed'); }
      });
      observer.observe(host);
    } catch { onProblem('load-failed'); }
    return () => {
      observer?.disconnect();
      markers.current = [];
      for (const event of events) { try { maps.Event.removeListener(event); } catch { /* detached */ } }
      for (const marker of onMap) { try { marker.setMap(null); } catch { /* detached */ } }
    };
  }, [layer,items,near,onProblem]);

  useEffect(() => {
    try {
      for (const [index, {node,marker}] of markers.current.entries()) {
        node.setAttribute('aria-pressed', String(index === selected));
        marker.setZIndex(index === selected ? 100 : index);
      }
    } catch { onProblem('load-failed'); }
  }, [layer,items,selected,onProblem]);

  return <div className="ed-live-map" role="region" aria-label="네이버 지도">
    <div className="ed-map-canvas" ref={container}/>
    {!layer && <span role="status">네이버 지도를 불러오는 중…</span>}
  </div>;
}
