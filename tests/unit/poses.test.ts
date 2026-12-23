import { describe, expect, it } from 'vitest';
import { Bone, BufferGeometry, Group, MeshBasicMaterial, Scene, Skeleton, SkinnedMesh } from 'three';
import { Poses } from '../../src/core/poses';

function street() {
  const world = new Scene(), group = new Group(), own = Skeleton.prototype.update;
  let worked = 0;
  Skeleton.prototype.update = function (this: Skeleton) { worked++; own.call(this); };
  const people = [0, 1].map(() => { const mesh = new SkinnedMesh(new BufferGeometry(), new MeshBasicMaterial()), bone = new Bone(); mesh.add(bone); mesh.bind(new Skeleton([bone])); group.add(mesh); return mesh; });
  world.add(group);
  return { world, people, worked: () => { const n = worked; worked = 0; return n; }, draw: () => { for (const { skeleton } of people) skeleton.update(); }, back: () => { Skeleton.prototype.update = own; } };
}

describe('how everybody stands', () => {
  it('is worked out once for the page\'s draw, its shadows and the other eye, and again for its next draw', () => {
    const { world, people, worked, draw, back } = street(), poses = new Poses();
    poses.find(world);
    poses.draws(); draw(); draw(); draw();
    expect(worked()).toBe(2);
    people[0]!.skeleton.bones[0]!.matrixWorld.makeTranslation(1, 2, 3);
    poses.draws(); draw();
    expect(worked()).toBe(2);
    expect([...people[0]!.skeleton.boneMatrices!].slice(12, 15)).toEqual([1, 2, 3]);
    poses.dispose(); back();
  });
  it('outside of such a frame, and after VR, it is the page\'s own again', () => {
    const { world, worked, draw, back } = street(), poses = new Poses(), before = Skeleton.prototype.update;
    poses.find(world);
    poses.draws(); draw(); poses.rest(); draw(); draw();
    expect(worked()).toBe(6);
    poses.dispose();
    expect(Skeleton.prototype.update).toBe(before);
    back();
  });
});
