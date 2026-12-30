import * as THREE from 'three';
import { AssetManager } from '../core/AssetManager';
import { WildlifeSpeciesId } from '../core/types';
import { WILDLIFE_SPECIES } from './WildlifeSpecies';

export interface ConstructedAnimalVisual {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationAction[];
  limbs: THREE.Object3D[];
  wings: THREE.Object3D[];
  tail?: THREE.Object3D;
  head?: THREE.Object3D;
  segments?: THREE.Object3D[];
}

export class WildlifeMeshFactory {
  private assets: AssetManager;

  constructor(assets: AssetManager) {
    this.assets = assets;
  }

  create(species: WildlifeSpeciesId): ConstructedAnimalVisual {
    const spec = WILDLIFE_SPECIES[species];
    const root = new THREE.Group();
    const limbs: THREE.Object3D[] = [];
    const wings: THREE.Object3D[] = [];

    // 1. Prefer genuine animated GLB models when available
    if (spec.glbKey && this.assets.hasModel(spec.glbKey)) {
      const cloned = this.assets.cloneModel(spec.glbKey, true);
      if (cloned) {
        cloned.scene.scale.setScalar(spec.scale);
        cloned.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        root.add(cloned.scene);

        let mixer: THREE.AnimationMixer | null = null;
        const clips: THREE.AnimationAction[] = [];
        if (cloned.animations.length > 0) {
          mixer = new THREE.AnimationMixer(cloned.scene);
          for (const anim of cloned.animations) {
            clips.push(mixer.clipAction(anim));
          }
          clips[0].play();
        }
        return { root, mixer, clips, limbs, wings };
      }
    }

    // 2. High-detail articulated anatomical rigs (sculpted capsules/lathes/limbs, zero blocky cubes)
    switch (species) {
      case 'tiger':
        return this.buildFeline(root, 0xd47a2a, 0x1c140e, 1.22, true);
      case 'leopard':
        return this.buildFeline(root, 0xc79e4a, 0x261d10, 1.05, false);
      case 'bear':
        return this.buildBear(root);
      case 'elephant':
        return this.buildElephant(root);
      case 'wild_boar':
        return this.buildBoar(root);
      case 'monkey':
        return this.buildMonkey(root);
      case 'rabbit':
        return this.buildRabbit(root);
      case 'crocodile':
        return this.buildCrocodile(root);
      case 'snake':
        return this.buildSnake(root);
      case 'turtle':
        return this.buildTurtle(root);
      case 'owl':
        return this.buildOwl(root);
      case 'peacock':
        return this.buildPeacock(root);
      case 'butterfly':
        return this.buildButterfly(root);
      case 'insects':
        return this.buildFireflyCluster(root);
      default:
        return this.buildFeline(root, 0x9c7246, 0x453220, 0.9, false);
    }
  }

  private mat(color: number, roughness = 0.8, metalness = 0.04, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
  }

  private addFourLegs(
    parent: THREE.Group,
    mat: THREE.Material,
    radius: number,
    len: number,
    spreadX: number,
    spreadZ: number,
    hipY: number
  ): THREE.Object3D[] {
    const legs: THREE.Object3D[] = [];
    const geom = new THREE.CapsuleGeometry(radius, len, 5, 8);
    geom.translate(0, -len * 0.5, 0);
    const coords = [
      [-spreadX, hipY, spreadZ],
      [spreadX, hipY, spreadZ],
      [-spreadX, hipY, -spreadZ],
      [spreadX, hipY, -spreadZ],
    ];
    for (const [x, y, z] of coords) {
      const m = new THREE.Mesh(geom, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      legs.push(m);
    }
    return legs;
  }

  private buildFeline(root: THREE.Group, coatColor: number, stripeColor: number, scale: number, striped: boolean): ConstructedAnimalVisual {
    const coat = this.mat(coatColor, 0.82);
    const dark = this.mat(stripeColor, 0.85);
    const belly = this.mat(0xe6d6bc, 0.85);
    const g = new THREE.Group();

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.95, 7, 12), coat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.82, 0);
    torso.castShadow = true;
    g.add(torso);

    // Subtle organic stripes/rosettes along spine
    for (let i = -2; i <= 2; i++) {
      const mark = new THREE.Mesh(
        new THREE.TorusGeometry(0.31, striped ? 0.032 : 0.024, 5, 10, Math.PI * 1.15),
        dark
      );
      mark.position.set(0, 0.84, i * 0.21);
      mark.rotation.z = -Math.PI * 0.08;
      g.add(mark);
    }

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.29, 10, 8), belly);
    chest.position.set(0, 0.72, 0.35);
    g.add(chest);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.96, 0.72);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), coat);
    skull.scale.set(0.95, 0.88, 1.12);
    headGroup.add(skull);
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.14, 5, 8), belly);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.05, 0.22);
    headGroup.add(snout);
    for (const sx of [-0.14, 0.14]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 6), coat);
      ear.position.set(sx, 0.19, -0.02);
      headGroup.add(ear);
    }
    g.add(headGroup);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.85, 5, 8), coat);
    tail.position.set(0, 0.82, -0.95);
    tail.rotation.x = 1.1;
    g.add(tail);

    const limbs = this.addFourLegs(g, coat, 0.085, 0.56, 0.22, 0.44, 0.68);
    g.scale.setScalar(scale);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], tail, head: headGroup };
  }

  private buildBear(root: THREE.Group): ConstructedAnimalVisual {
    const fur = this.mat(0x4a3424, 0.92);
    const snoutMat = this.mat(0x73563e, 0.88);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 0.95, 8, 14), fur);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.98, 0);
    body.castShadow = true;
    g.add(body);

    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), fur);
    hump.position.set(0, 1.18, 0.34);
    g.add(hump);

    const head = new THREE.Group();
    head.position.set(0, 1.12, 0.88);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), fur));
    const muzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.18, 5, 8), snoutMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.06, 0.28);
    head.add(muzzle);
    for (const sx of [-0.21, 0.21]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), fur);
      ear.position.set(sx, 0.24, -0.04);
      head.add(ear);
    }
    g.add(head);

    const limbs = this.addFourLegs(g, fur, 0.16, 0.65, 0.36, 0.5, 0.78);
    g.scale.setScalar(1.22);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head };
  }

  private buildElephant(root: THREE.Group): ConstructedAnimalVisual {
    const skin = this.mat(0x6c6e70, 0.92);
    const ivory = this.mat(0xf2ecd8, 0.45);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.76, 1.15, 8, 14), skin);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 1.48, 0);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 1.72, 0.98);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), skin));

    // Curved trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.075, 1.35, 8), skin);
    trunk.position.set(0, -0.58, 0.46);
    trunk.rotation.x = 0.28;
    head.add(trunk);

    // Flapping ears
    for (const sx of [-0.52, 0.52]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.06, 10), skin);
      ear.rotation.z = Math.PI / 2;
      ear.rotation.y = sx > 0 ? -0.35 : 0.35;
      ear.position.set(sx, 0.05, -0.05);
      head.add(ear);
    }

    // Ivory tusks
    for (const sx of [-0.22, 0.22]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.72, 7), ivory);
      tusk.rotation.x = Math.PI * 0.62;
      tusk.position.set(sx, -0.25, 0.52);
      head.add(tusk);
    }
    g.add(head);

    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.025, 0.85, 6), skin);
    tail.position.set(0, 1.25, -1.08);
    tail.rotation.x = -0.25;
    g.add(tail);

    const limbs = this.addFourLegs(g, skin, 0.22, 1.02, 0.48, 0.62, 1.15);
    g.scale.setScalar(1.42);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head, tail };
  }

  private buildBoar(root: THREE.Group): ConstructedAnimalVisual {
    const hide = this.mat(0x4b3b30, 0.9);
    const tuskMat = this.mat(0xe6dec5, 0.5);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.58, 7, 10), hide);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.56, 0);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.58, 0.52);
    head.add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 8), hide));
    head.children[0].rotation.x = Math.PI / 2;
    for (const sx of [-0.12, 0.12]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 6), tuskMat);
      tusk.position.set(sx, -0.02, 0.14);
      tusk.rotation.z = sx > 0 ? -0.45 : 0.45;
      head.add(tusk);
    }
    g.add(head);

    const limbs = this.addFourLegs(g, hide, 0.075, 0.34, 0.2, 0.32, 0.42);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head };
  }

  private buildMonkey(root: THREE.Group): ConstructedAnimalVisual {
    const fur = this.mat(0x6b4c32, 0.88);
    const face = this.mat(0xc2997a, 0.78);
    const g = new THREE.Group();

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.38, 6, 10), fur);
    torso.position.set(0, 0.56, 0);
    torso.rotation.x = 0.25;
    torso.castShadow = true;
    g.add(torso);

    const head = new THREE.Group();
    head.position.set(0, 0.88, 0.1);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), fur));
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), face);
    muzzle.position.set(0, -0.03, 0.09);
    head.add(muzzle);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.65, 5, 6), fur);
    tail.position.set(0, 0.48, -0.28);
    tail.rotation.x = -0.85;
    g.add(tail);

    const limbs = this.addFourLegs(g, fur, 0.048, 0.38, 0.14, 0.12, 0.48);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head, tail };
  }

  private buildRabbit(root: THREE.Group): ConstructedAnimalVisual {
    const fur = this.mat(0xb8a388, 0.9);
    const white = this.mat(0xf2efe9, 0.9);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), fur);
    body.scale.set(0.85, 0.85, 1.3);
    body.position.set(0, 0.24, 0);
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.36, 0.24);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), fur));
    for (const sx of [-0.055, 0.055]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.18, 4, 6), fur);
      ear.position.set(sx, 0.17, -0.02);
      ear.rotation.z = sx > 0 ? -0.18 : 0.18;
      head.add(ear);
    }
    g.add(head);

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 6), white);
    tail.position.set(0, 0.22, -0.28);
    g.add(tail);

    const limbs = this.addFourLegs(g, fur, 0.04, 0.16, 0.11, 0.14, 0.2);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head, tail };
  }

  private buildCrocodile(root: THREE.Group): ConstructedAnimalVisual {
    const scales = this.mat(0x3b4d31, 0.72, 0.08);
    const belly = this.mat(0x888a68, 0.78);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.45, 7, 10), scales);
    body.rotation.x = Math.PI / 2;
    body.scale.set(1.25, 1, 0.62);
    body.position.set(0, 0.26, 0);
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.28, 1.15);
    const jaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.68, 5, 8), scales);
    jaw.rotation.x = Math.PI / 2;
    jaw.scale.set(1.15, 1, 0.55);
    head.add(jaw);
    const under = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.6, 4, 6), belly);
    under.rotation.x = Math.PI / 2;
    under.position.y = -0.06;
    head.add(under);
    g.add(head);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.45, 7), scales);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0.22, -1.55);
    g.add(tail);

    const limbs = this.addFourLegs(g, scales, 0.085, 0.24, 0.36, 0.55, 0.26);
    g.scale.setScalar(1.28);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head, tail };
  }

  private buildSnake(root: THREE.Group): ConstructedAnimalVisual {
    const scaleMat = this.mat(0x2e6e37, 0.45, 0.12);
    const segments: THREE.Object3D[] = [];
    for (let i = 0; i < 8; i++) {
      const r = 0.075 * (1 - i * 0.08);
      const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), scaleMat);
      seg.scale.set(1, 0.72, 1.85);
      seg.position.set(0, r * 0.7, -i * 0.18);
      root.add(seg);
      segments.push(seg);
    }
    return { root, mixer: null, clips: [], limbs: [], wings: [], segments };
  }

  private buildTurtle(root: THREE.Group): ConstructedAnimalVisual {
    const shellMat = this.mat(0x495439, 0.68, 0.08);
    const skinMat = this.mat(0x6e7350, 0.82);
    const g = new THREE.Group();

    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), shellMat);
    shell.scale.set(1.0, 0.72, 1.2);
    shell.position.y = 0.16;
    shell.castShadow = true;
    g.add(shell);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), skinMat);
    head.position.set(0, 0.24, 0.56);
    g.add(head);

    const limbs = this.addFourLegs(g, skinMat, 0.075, 0.14, 0.34, 0.28, 0.18);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head };
  }

  private buildOwl(root: THREE.Group): ConstructedAnimalVisual {
    const feather = this.mat(0x6e5a47, 0.88);
    const chest = this.mat(0xd4c7b4, 0.88);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.26, 6, 10), feather);
    body.position.y = 0.32;
    g.add(body);
    const front = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), chest);
    front.position.set(0, 0.28, 0.08);
    g.add(front);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), feather);
    head.position.set(0, 0.52, 0.03);
    g.add(head);

    const wings: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.24), feather);
      wing.position.set(sx * 0.32, 0.38, 0);
      g.add(wing);
      wings.push(wing);
    }
    root.add(g);
    return { root, mixer: null, clips: [], limbs: [], wings, head };
  }

  private buildPeacock(root: THREE.Group): ConstructedAnimalVisual {
    const royalBlue = this.mat(0x14539a, 0.42, 0.28);
    const emerald = this.mat(0x1a8f5e, 0.38, 0.35);
    const goldEye = this.mat(0xdba832, 0.35, 0.4);
    const g = new THREE.Group();

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 6, 10), royalBlue);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.56, 0);
    g.add(body);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.45, 8), royalBlue);
    neck.position.set(0, 0.85, 0.24);
    g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), royalBlue);
    head.position.set(0, 1.08, 0.28);
    g.add(head);

    // Ornate fanned plumage tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.62, -0.25);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(0.95, 14, 0, Math.PI), emerald);
    fan.rotation.x = -0.35;
    tail.add(fan);
    for (let i = 0; i < 7; i++) {
      const a = 0.25 + (i / 6) * (Math.PI - 0.5);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), goldEye);
      eye.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.03);
      tail.add(eye);
    }
    g.add(tail);

    const limbs = this.addFourLegs(g, this.mat(0x7d6b47), 0.028, 0.38, 0.09, 0.02, 0.42).slice(0, 2);
    root.add(g);
    return { root, mixer: null, clips: [], limbs, wings: [], head, tail };
  }

  private buildButterfly(root: THREE.Group): ConstructedAnimalVisual {
    const wingMat = this.mat(0x28b5f5, 0.35, 0.25, 0x0d5d8a, 0.45);
    const wings: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.22, 8), wingMat);
      w.material.side = THREE.DoubleSide;
      w.position.set(sx * 0.16, 0, 0);
      w.rotation.x = Math.PI / 2;
      root.add(w);
      wings.push(w);
    }
    return { root, mixer: null, clips: [], limbs: [], wings };
  }

  private buildFireflyCluster(root: THREE.Group): ConstructedAnimalVisual {
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xbaff66 });
    const segments: THREE.Object3D[] = [];
    for (let i = 0; i < 5; i++) {
      const bug = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), glowMat);
      bug.position.set((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 2.2);
      root.add(bug);
      segments.push(bug);
    }
    return { root, mixer: null, clips: [], limbs: [], wings: [], segments };
  }
}
