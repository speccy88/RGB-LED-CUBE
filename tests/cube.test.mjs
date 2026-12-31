import test from 'node:test';
import assert from 'node:assert/strict';
import {samplePattern, patterns} from '../patterns.js';
import {geometry} from '../geometry.js';
import {camera, initialView} from '../view.js';
import {packet} from '../link.js';

test('All patterns provide 27 finite RGB values in range, repeatable at a given time',()=>{
  const a=new Float32Array(108), b=new Float32Array(108);
  for(let m=0;m<patterns.length;m++) {
    for(let step=0;step<3600;step+=7) {
      a.fill(NaN);
      const t=step/60;
      samplePattern(a,m,t); samplePattern(b,m,t);
      assert.deepEqual(a,b);
      assert.ok(a.every(x=>x>=0&&x<=1));
      for(let j=3;j<108;j+=4)assert.equal(a[j],1);
    }
  }
});

test('The address test isolates each LED in the RGB3 payload',()=>{
  const values=new Float32Array(108);
  for(let n=0;n<27;n++) {
    samplePattern(values,1,0,n);
    const drive=Uint8Array.from({length:81},(_,i)=>Math.round(values[i+Math.floor(i/3)]*255));
    const bytes=packet(drive,n);
    const expected=new Uint8Array(81);
    expected.set([245,159,0],3*n);
    assert.deepEqual(bytes.slice(6,87),expected);
  }
});

test('Indexed shapes and the default projection are valid',()=>{
  const {vertices,indices,baseCount,ledCount}=geometry();
  assert.ok(vertices.every(Number.isFinite));
  assert.ok(indices.every(i=>i*7<vertices.length));
  assert.equal(baseCount+ledCount,indices.length);
  for(const [w,h] of [[380,430],[1000,850],[550,330]]) {
    const v=camera(w,h,65,initialView);
    for(let n=0;n<27;n++) {
      const {x,y,scale}=v.project(n%3-1,Math.floor(n/9)-1,Math.floor(n/3)%3-1);
      assert.ok(x>.16*scale&&x<w-.16*scale&&y>.20*scale&&y<h-65-.16*scale);
    }
  }
});
