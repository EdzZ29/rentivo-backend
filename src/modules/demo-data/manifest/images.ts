/**
 * Demo image files under MEDIA_ROOT (storage/public). Car photos were provided by the project
 * owner (storage/public/demo/cars/README.md); everything else is a flat illustration until real
 * photos exist. Swapping an image is a change here only.
 */
export interface DemoImage {
  path: string;
  width: number;
  height: number;
}

const photo = (file: string, width: number, height: number): DemoImage => ({
  path: `demo/cars/${file}.webp`,
  width,
  height,
});
const illustration = (file: string): DemoImage => ({
  path: `demo/illustrations/${file}.svg`,
  width: 640,
  height: 400,
});

export const CAR_PHOTOS = {
  toyotaVios: photo('toyota-vios', 1200, 750),
  toyotaAvanza: photo('toyota-avanza', 1200, 750),
  toyotaInnova: photo('toyota-innova', 1200, 750),
  toyotaFortuner: photo('toyota-fortuner', 1200, 750),
  toyotaHilux: photo('toyota-hilux', 1200, 750),
  toyotaHiaceCommuter: photo('toyota-hiace-commuter', 640, 400),
  toyotaHiaceGrandia: photo('toyota-hiace-gl-grandia', 640, 400),
  mitsubishiMonteroSport: photo('mitsubishi-montero-sport', 1200, 750),
  mitsubishiTriton: photo('mitsubishi-triton', 640, 400),
  nissanLivina: photo('nissan-livina', 1200, 750),
  nissanNavara: photo('nissan-navara-ve', 640, 400),
  nissanTerra: photo('nissan-terra', 1200, 750),
  nissanUrvan: photo('nissan-urvan', 640, 400),
} as const;

export const ILLUSTRATIONS = {
  scooter: illustration('scooter'),
  camera: illustration('camera'),
  drone: illustration('drone'),
  actionCamera: illustration('action-camera'),
  condo: illustration('condo'),
  room: illustration('room'),
  house: illustration('house'),
  office: illustration('office'),
  drill: illustration('drill'),
  speaker: illustration('speaker'),
  tent: illustration('tent'),
  kayak: illustration('kayak'),
  bicycle: illustration('bicycle'),
  laptop: illustration('laptop'),
  gadget: illustration('gadget'),
  guitar: illustration('guitar'),
  sofa: illustration('sofa'),
  boat: illustration('boat'),
  box: illustration('box'),
} as const;
