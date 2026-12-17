import * as THREE from 'three';

interface ParticleItem {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

export class TurfParticlePool {
  public mesh: THREE.InstancedMesh;
  private particles: ParticleItem[] = [];
  private maxCount: number;
  private dummy = new THREE.Object3D();
  private cursor = 0;

  constructor(maxCount = 160, isRain = false) {
    this.maxCount = maxCount;
    const geo = isRain
      ? new THREE.BoxGeometry(0.02, 0.55, 0.02)
      : new THREE.SphereGeometry(0.06, 5, 5);
    const mat = new THREE.MeshBasicMaterial({
      color: isRain ? 0xcbd5e1 : 0xe0f2fe,
      transparent: true,
      opacity: isRain ? 0.38 : 0.72,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        active: isRain,
        x: isRain ? (Math.random() - 0.5) * 95 : 0,
        y: isRain ? Math.random() * 24 : -50,
        z: isRain ? (Math.random() - 0.5) * 60 : 0,
        vx: isRain ? -1.5 : 0,
        vy: isRain ? -24 : 0,
        vz: 0,
        life: isRain ? 1 : 0,
        maxLife: 1,
        scale: isRain ? 1 : 0,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  public emitTurfSpray(x: number, y: number, z: number, count: number, power: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxCount;
      const angle = Math.random() * Math.PI * 2;
      const spd = (1.5 + Math.random() * 3.5) * power;
      p.active = true;
      p.x = x;
      p.y = Math.max(0.05, y);
      p.z = z;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.2 + Math.random() * 3.2 * power;
      p.vz = Math.sin(angle) * spd;
      p.life = 0.35 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.scale = 0.7 + Math.random() * 0.8;
    }
  }

  public update(dt: number, isRain = false) {
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i];
      if (isRain) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < 0) {
          p.y = 22 + Math.random() * 6;
          p.x = (Math.random() - 0.5) * 95;
          p.z = (Math.random() - 0.5) * 60;
        }
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      if (!p.active) {
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.02, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(p.scale * t);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
