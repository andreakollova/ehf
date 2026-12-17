import * as THREE from 'three';
import type { CameraModeId } from '../core/types';

export class CameraDirector {
  private currentPos = new THREE.Vector3(0, 24, 34);
  private currentLook = new THREE.Vector3(0, 0, 0);
  private desiredPos = new THREE.Vector3();
  private desiredLook = new THREE.Vector3();

  public reset(pos: THREE.Vector3, look: THREE.Vector3, camera: THREE.PerspectiveCamera) {
    this.currentPos.copy(pos);
    this.currentLook.copy(look);
    camera.position.copy(pos);
    camera.lookAt(look);
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    opts: {
      mode: CameraModeId;
      ballX: number;
      ballY: number;
      ballZ: number;
      focusPlayerX: number;
      focusPlayerZ: number;
      focusPlayerRotY: number;
      isReplay: boolean;
      replayOrbitAngle: number;
      attackingGoalX: number;
      ballSpeed: number;
    }
  ) {
    if (opts.isReplay) {
      const r = 13.5;
      this.desiredPos.set(
        opts.ballX + Math.cos(opts.replayOrbitAngle) * r,
        5.2 + Math.sin(opts.replayOrbitAngle * 0.5) * 1.4,
        opts.ballZ + Math.sin(opts.replayOrbitAngle) * r
      );
      this.desiredLook.set(opts.ballX, Math.max(0.4, opts.ballY), opts.ballZ);
      this.applyDamped(dt, camera, 6.5, 42);
      return;
    }

    switch (opts.mode) {
      case 'broadcast': {
        const bx = THREE.MathUtils.clamp(opts.ballX, -38, 38);
        const bz = THREE.MathUtils.clamp(opts.ballZ, -18, 18);
        const zoomIn = Math.abs(bx) > 26 ? 3.5 : 0;
        this.desiredPos.set(bx * 0.68, 22 - zoomIn * 0.5, 31 + bz * 0.45 - zoomIn);
        this.desiredLook.set(bx * 0.85, 0.5, bz * 0.72);
        this.applyDamped(dt, camera, 5.2, 42 + Math.min(4, opts.ballSpeed * 0.08));
        break;
      }
      case 'end_to_end': {
        const dir = opts.attackingGoalX >= 0 ? -1 : 1;
        this.desiredPos.set(opts.ballX + dir * 24, 15, opts.ballZ * 0.55);
        this.desiredLook.set(opts.ballX - dir * 12, 0.6, opts.ballZ * 0.65);
        this.applyDamped(dt, camera, 5.0, 48);
        break;
      }
      case 'tactical': {
        this.desiredPos.set(opts.ballX * 0.35, 44, 24);
        this.desiredLook.set(opts.ballX * 0.45, 0, opts.ballZ * 0.3);
        this.applyDamped(dt, camera, 4.5, 46);
        break;
      }
      case 'player_lock': {
        const backX = Math.sin(opts.focusPlayerRotY) * -9.5;
        const backZ = Math.cos(opts.focusPlayerRotY) * -9.5;
        this.desiredPos.set(opts.focusPlayerX + backX, 6.2, opts.focusPlayerZ + backZ);
        this.desiredLook.set(
          (opts.focusPlayerX + opts.ballX) * 0.5,
          1.0,
          (opts.focusPlayerZ + opts.ballZ) * 0.5
        );
        this.applyDamped(dt, camera, 6.5, 52);
        break;
      }
      case 'set_piece': {
        const dir = opts.attackingGoalX >= 0 ? -1 : 1;
        this.desiredPos.set(opts.ballX + dir * 14, 7.5, opts.ballZ + 8);
        this.desiredLook.set(opts.attackingGoalX, 1.1, 0);
        this.applyDamped(dt, camera, 5.8, 44);
        break;
      }
      case 'shootout': {
        const dir = opts.attackingGoalX >= 0 ? -1 : 1;
        this.desiredPos.set(opts.focusPlayerX + dir * 11, 5.4, opts.focusPlayerZ * 0.5 + 3.5);
        this.desiredLook.set(opts.attackingGoalX, 1.0, 0);
        this.applyDamped(dt, camera, 6.2, 48);
        break;
      }
    }
  }

  private applyDamped(dt: number, camera: THREE.PerspectiveCamera, lambda: number, targetFov: number) {
    this.currentPos.x = THREE.MathUtils.damp(this.currentPos.x, this.desiredPos.x, lambda, dt);
    this.currentPos.y = THREE.MathUtils.damp(this.currentPos.y, this.desiredPos.y, lambda, dt);
    this.currentPos.z = THREE.MathUtils.damp(this.currentPos.z, this.desiredPos.z, lambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this.desiredLook.x, lambda + 1.5, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this.desiredLook.y, lambda + 1.5, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this.desiredLook.z, lambda + 1.5, dt);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);

    const newFov = THREE.MathUtils.damp(camera.fov, targetFov, 4.0, dt);
    if (Math.abs(newFov - camera.fov) > 0.05) {
      camera.fov = newFov;
      camera.updateProjectionMatrix();
    }
  }
}
