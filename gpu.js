import { geometry } from './geometry.js';

export async function gpuRenderer(canvas, onFailure) {
  const [adapter,source] = await Promise.all([
    navigator.gpu.requestAdapter({powerPreference:'low-power'}),
    fetch(new URL('./cube.wgsl',import.meta.url)).then(r=>{
      if(!r.ok) throw Error('Shader introuvable');
      return r.text();
    })
  ]);
  if(!adapter) throw Error('Adaptateur GPU indisponible');
  const device=await adapter.requestDevice();
  let stopped=false, depth, color, ctx;
  const dispose=()=>{
    if(stopped) return;
    stopped=true;
    color?.destroy(); depth?.destroy();
    ctx?.unconfigure(); device.destroy();
  };
  device.lost.then(info=>{if(!stopped) onFailure(info.message);});
  device.addEventListener('uncapturederror',ev=>{if(!stopped) onFailure(ev.error.message);});
  try {
    const code=device.createShaderModule({code:source,label:'RGB LED CUBE'});
    const format=navigator.gpu.getPreferredCanvasFormat();
    const {vertices,indices,baseCount,ledCount}=geometry();
    function staticBuffer(data,usage) {
      const buf=device.createBuffer({size:data.byteLength,usage,mappedAtCreation:true});
      new data.constructor(buf.getMappedRange()).set(data);
      buf.unmap();
      return buf;
    }
    const vb=staticBuffer(vertices,GPUBufferUsage.VERTEX);
    const ib=staticBuffer(indices,GPUBufferUsage.INDEX);
    const floats=new Float32Array(20+27*4);
    const uniform=device.createBuffer({size:floats.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const groupLayout=device.createBindGroupLayout({entries:[{
      binding:0, visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT, buffer:{type:'uniform'}
    }]});
    const layout=device.createPipelineLayout({bindGroupLayouts:[groupLayout]});
    const group=device.createBindGroup({layout:groupLayout,entries:[{binding:0,resource:{buffer:uniform}}]});
    const attributes=[{arrayStride:28,attributes:[
      {shaderLocation:0,format:'float32x3',offset:0},
      {shaderLocation:1,format:'float32x3',offset:12},
      {shaderLocation:2,format:'float32',offset:24}
    ]}];
    const samples=4;
    const additive={color:{srcFactor:'one',dstFactor:'one'},alpha:{srcFactor:'zero',dstFactor:'one'}};
    function pipeline(vert,frag,buffers,blend) {
      return device.createRenderPipelineAsync({
        label:frag,layout,vertex:{module:code,entryPoint:vert,buffers},
        fragment:{module:code,entryPoint:frag,targets:[{format,blend}]},
        depthStencil:{format:'depth24plus',depthWriteEnabled:frag==='surface',depthCompare:'less-equal'},
        multisample:{count:samples}
      });
    }
    const [bg,mesh,glow]=await Promise.all([
      pipeline('backVertex','backdrop',[]),
      pipeline('vertex','surface',attributes),
      pipeline('lightVertex','bloom',[],additive)
    ]);
    ctx=canvas.getContext('webgpu');
    ctx.configure({device,format,alphaMode:'opaque'});
    function attachment(format) {
      return device.createTexture({size:[canvas.width,canvas.height],sampleCount:samples,format,usage:GPUTextureUsage.RENDER_ATTACHMENT});
    }
    let pending=0;
    function draw(view,rgb,halo) {
      if(stopped) return false;
      // Bound queue depth on slow adapters. The next frame uses the newest state.
      if(pending>=2) return false;
      const w=canvas.width,h=canvas.height;
      if(!depth || depth.width!==w || depth.height!==h) {
        depth?.destroy(); color?.destroy();
        depth=attachment('depth24plus');color=attachment(format);
      }
      floats.set(view.right,0); floats.set(view.up,4); floats.set(view.eye,8);
      floats.set([w,h,view.cx,view.cy,view.unit,view.distance,halo,w/Math.max(1,canvas.clientWidth)],12);
      for(let i=0;i<27;i++) for(let c=0;c<3;c++) floats[20+4*i+c]=rgb[i*3+c]/255;
      device.queue.writeBuffer(uniform,0,floats);
      const enc=device.createCommandEncoder();
      const pass=enc.beginRenderPass({
        colorAttachments:[{view:color.createView(),resolveTarget:ctx.getCurrentTexture().createView(),
          clearValue:[0,0,0,1],loadOp:'clear',storeOp:'discard'}],
        depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}
      });
      pass.setBindGroup(0,group);
      pass.setPipeline(bg); pass.draw(6);
      pass.setPipeline(mesh); pass.setVertexBuffer(0,vb); pass.setIndexBuffer(ib,'uint16');
      pass.drawIndexed(baseCount);
      pass.drawIndexed(ledCount,27,baseCount);
      if(halo>0) { pass.setPipeline(glow); pass.draw(6,27); }
      pass.end();
      device.queue.submit([enc.finish()]);
      pending++;
      device.queue.onSubmittedWorkDone().then(()=>{pending--;},()=>{pending--;});
      return true;
    }
    return {draw,dispose};
  } catch(error) {
    dispose();
    throw error;
  }
}
