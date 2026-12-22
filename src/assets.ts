import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export type ModelKey =
  | 'baseball_bat'
  | 'sledgehammer'
  | 'tv'
  | 'crt_tv'
  | 'fridge'
  | 'table'
  | 'coffee_table'
  | 'chair'
  | 'armchair'
  | 'sofa'
  | 'lamp'
  | 'bookshelf'
  | 'dresser'
  | 'filing_cabinet'
  | 'microwave'
  | 'computer'
  | 'printer'
  | 'washer'
  | 'vending_machine'
  | 'water_cooler'
  | 'standing_fan'
  | 'stereo'
  | 'crate'
  | 'plant'
  | 'wardrobe'
  | 'bed'
  | 'office_desk'
  | 'mirror'
  | 'telephone'
  | 'wall_clock'
  | 'arcade_machine'
  | 'medical_cart'
  | 'hospital_bed'
  | 'lab_console'
  | 'glass_display'
  | 'ceramic_vase'
  | 'picture_frame'
  | 'radio'
  | 'zombie'
  | 'ghost'
  | 'observer';

export type TextureKey =
  | 'wall_living'
  | 'wall_backrooms'
  | 'wall_kitchen'
  | 'wall_storage'
  | 'wall_concrete_damp'
  | 'wall_hotel'
  | 'wall_hospital'
  | 'wall_lab'
  | 'ceiling_backrooms'
  | 'floor_wood'
  | 'floor_carpet'
  | 'floor_tile'
  | 'floor_hotel_carpet'
  | 'floor_flooded';

const MODEL_KEYS: ModelKey[] = [
  'baseball_bat',
  'sledgehammer',
  'tv',
  'crt_tv',
  'fridge',
  'table',
  'coffee_table',
  'chair',
  'armchair',
  'sofa',
  'lamp',
  'bookshelf',
  'dresser',
  'filing_cabinet',
  'microwave',
  'computer',
  'printer',
  'washer',
  'vending_machine',
  'water_cooler',
  'standing_fan',
  'stereo',
  'crate',
  'plant',
  'wardrobe',
  'bed',
  'office_desk',
  'mirror',
  'telephone',
  'wall_clock',
  'arcade_machine',
  'medical_cart',
  'hospital_bed',
  'lab_console',
  'glass_display',
  'ceramic_vase',
  'picture_frame',
  'radio',
  'zombie',
  'ghost',
  'observer',
];

const TEXTURE_KEYS: TextureKey[] = [
  'wall_living',
  'wall_backrooms',
  'wall_kitchen',
  'wall_storage',
  'wall_concrete_damp',
  'wall_hotel',
  'wall_hospital',
  'wall_lab',
  'ceiling_backrooms',
  'floor_wood',
  'floor_carpet',
  'floor_tile',
  'floor_hotel_carpet',
  'floor_flooded',
];

export class AssetLibrary {
  private models = new Map<ModelKey, THREE.Group>();
  private textures = new Map<TextureKey, THREE.Texture>();
  private gltfLoader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();

  public async loadAll(maxAnisotropy: number): Promise<void> {
    const modelPromises = MODEL_KEYS.map(async (key) => {
      const gltf = await this.gltfLoader.loadAsync(`assets/models/${key}.glb`);
      const root = gltf.scene;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
      this.models.set(key, root);
    });

    const texPromises = TEXTURE_KEYS.map(async (key) => {
      const tex = await this.texLoader.loadAsync(`assets/textures/${key}.png`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, maxAnisotropy);
      this.textures.set(key, tex);
    });

    await Promise.all([...modelPromises, ...texPromises]);
  }

  public cloneModel(key: ModelKey): THREE.Group {
    const src = this.models.get(key);
    if (!src) {
      return new THREE.Group();
    }
    const clone = src.clone(true);
    // Clone materials per prop instance so damage/crack tinting doesn't bleed across props
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
      }
    });
    return clone;
  }

  public getTiledTexture(key: TextureKey, repeatX: number, repeatY: number): THREE.Texture {
    const base = this.textures.get(key);
    if (!base) {
      return new THREE.Texture();
    }
    const tex = base.clone();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    return tex;
  }
}
