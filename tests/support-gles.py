"""Compile/link actual Three.js shader sources with a headless GLES3 context."""
import ctypes as C
import json
import math
import os
import sys

os.environ['EGL_PLATFORM']='surfaceless'
try:
    egl=C.CDLL('libEGL.so.1')
except OSError:
    sys.exit(77)
P,I,U=C.c_void_p,C.c_int,C.c_uint
def api(name,result,*args):
    function=getattr(egl,name);function.restype=result;function.argtypes=list(args);return function
display=api('eglGetDisplay',P,P)(None)
if not api('eglInitialize',U,P,C.POINTER(I),C.POINTER(I))(display,C.byref(I()),C.byref(I())):
    sys.exit(77)
config=P();count=I()
attributes=(I*15)(0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3033,1,0x3040,4,0x3038,0,0)
assert api('eglChooseConfig',U,P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I))(display,attributes,C.byref(config),1,C.byref(count)) and count.value
surface=api('eglCreatePbufferSurface',P,P,P,C.POINTER(I))(display,config,(I*5)(0x3057,16,0x3056,16,0x3038))
context=api('eglCreateContext',P,P,P,P,C.POINTER(I))(display,config,None,(I*3)(0x3098,3,0x3038))
assert api('eglMakeCurrent',U,P,P,P,P)(display,surface,surface,context)
address=api('eglGetProcAddress',P,C.c_char_p)
def gl(name,result,*args):
    return C.CFUNCTYPE(result,*args)(address(name.encode()))
create=gl('glCreateShader',U,U);source=gl('glShaderSource',None,U,I,C.POINTER(C.c_char_p),P)
compile_shader=gl('glCompileShader',None,U);shader_status=gl('glGetShaderiv',None,U,U,C.POINTER(I));shader_log=gl('glGetShaderInfoLog',None,U,I,P,P)
create_program=gl('glCreateProgram',U);attach=gl('glAttachShader',None,U,U);link=gl('glLinkProgram',None,U)
program_status=gl('glGetProgramiv',None,U,U,C.POINTER(I));program_log=gl('glGetProgramInfoLog',None,U,I,P,P)
delete_shader=gl('glDeleteShader',None,U);delete_program=gl('glDeleteProgram',None,U)
def raster(program, spec):
    # Render the real shader/geometry into float HDR, where NaNs remain visible
    # to readback instead of silently turning into zero in an 8-bit screenshot.
    viewport=gl('glViewport',None,I,I,I,I);use=gl('glUseProgram',None,U)
    bind_fbo=gl('glBindFramebuffer',None,U,U);generate_fbo=gl('glGenFramebuffers',None,I,C.POINTER(U))
    generate_tex=gl('glGenTextures',None,I,C.POINTER(U));bind_tex=gl('glBindTexture',None,U,U)
    tex_image=gl('glTexImage2D',None,U,I,I,I,I,I,U,U,P);tex_param=gl('glTexParameteri',None,U,U,I)
    attach_tex=gl('glFramebufferTexture2D',None,U,U,U,U,I)
    fbo=U();texture=U();generate_fbo(1,C.byref(fbo));generate_tex(1,C.byref(texture));bind_tex(0x0de1,texture.value)
    width,height=spec.get('width',64),spec.get('height',32)
    tex_image(0x0de1,0,0x8814,width,height,0,0x1908,0x1406,None);tex_param(0x0de1,0x2801,0x2600);tex_param(0x0de1,0x2800,0x2600)
    bind_fbo(0x8d40,fbo.value);attach_tex(0x8d40,0x8ce0,0x0de1,texture.value,0)
    assert gl('glCheckFramebufferStatus',U,U)(0x8d40)==0x8cd5
    use(program);viewport(0,0,width,height)
    generate_buffer=gl('glGenBuffers',None,I,C.POINTER(U));bind_buffer=gl('glBindBuffer',None,U,U);buffer_data=gl('glBufferData',None,U,C.c_ssize_t,P,U)
    buffers=[];arrays=[]
    for name,values in spec['attributes'].items():
        location=gl('glGetAttribLocation',I,U,C.c_char_p)(program,name.encode())
        if location<0:continue
        size=values.get('size',3) if isinstance(values,dict) else 3
        values=values['data'] if isinstance(values,dict) else values
        data=(C.c_float*len(values))(*values);arrays.append(data);buffer=U();generate_buffer(1,C.byref(buffer));buffers.append(buffer)
        bind_buffer(0x8892,buffer.value);buffer_data(0x8892,C.sizeof(data),data,0x88e4)
        gl('glEnableVertexAttribArray',None,U)(location);gl('glVertexAttribPointer',None,U,I,U,U,I,P)(location,size,0x1406,0,0,None)
    read=gl('glReadPixels',None,I,I,I,I,U,U,P);pixels=(C.c_float*(width*height*4))();coverage=0;samplers={}
    for frame_index,uniforms in enumerate(spec['frames']):
        for name,entry in uniforms.items():
            location=gl('glGetUniformLocation',I,U,C.c_char_p)(program,name.encode())
            if location<0:continue
            kind,value=entry['kind'],entry['value']
            if kind=='f':gl('glUniform1f',None,I,C.c_float)(location,value)
            elif kind=='t':
                if value not in samplers:
                    from PIL import Image
                    image=Image.open(value).convert('RGBA').transpose(Image.Transpose.FLIP_TOP_BOTTOM)
                    sampler=U();generate_tex(1,C.byref(sampler));unit=len(samplers)+1;samplers[value]=(sampler,unit)
                    gl('glActiveTexture',None,U)(0x84c0+unit);bind_tex(0x0de1,sampler.value)
                    data=C.create_string_buffer(image.tobytes());tex_image(0x0de1,0,0x8058,*image.size,0,0x1908,0x1401,data)
                    for key,setting in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812f),(0x2803,0x812f)]:tex_param(0x0de1,key,setting)
                gl('glUniform1i',None,I,I)(location,samplers[value][1])
            else:
                data=(C.c_float*len(value))(*value)
                if kind=='v2':gl('glUniform2fv',None,I,I,P)(location,len(value)//2,data)
                elif kind=='v3':gl('glUniform3fv',None,I,I,P)(location,len(value)//3,data)
                elif kind=='v4':gl('glUniform4fv',None,I,I,P)(location,len(value)//4,data)
                elif kind=='m3':gl('glUniformMatrix3fv',None,I,I,U,P)(location,1,0,data)
                elif kind=='m4':gl('glUniformMatrix4fv',None,I,I,U,P)(location,1,0,data)
        gl('glClearColor',None,C.c_float,C.c_float,C.c_float,C.c_float)(0,0,0,0);gl('glClear',None,U)(0x4000)
        gl('glDrawArrays',None,U,I,I)(spec.get('mode',0x0004),0,spec['count']);read(0,0,width,height,0x1908,0x1406,pixels)
        assert gl('glGetError',U)()==0
        assert all(math.isfinite(value) for value in pixels), 'non-finite HDR pixel during a close edge view'
        coverage+=sum(pixels[i+3]>0 for i in range(0,len(pixels),4))
        if spec.get('outputs'):
            from PIL import Image
            rgba=bytes(round(max(0,min(1,value))*255) for value in pixels)
            from io import BytesIO
            from pathlib import Path
            encoded=BytesIO()
            Image.frombytes('RGBA',(width,height),rgba).transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(encoded,format='PNG')
            Path(spec['outputs'][frame_index]).write_bytes(encoded.getvalue())
        if spec.get('check_contrast'):
            light=[sum(pixels[i:i+3])/3 for i in range(0,len(pixels),4)]
            mean=sum(light)/len(light);variance=sum((value-mean)**2 for value in light)/len(light)
            assert .015<mean<.97 and variance>.005,'the effect must retain an image, not a black or white screen'
    assert coverage>0, 'shader must cover actual pixels, not just compile'
    for buffer in buffers:gl('glDeleteBuffers',None,I,C.POINTER(U))(1,C.byref(buffer))
    gl('glDeleteFramebuffers',None,I,C.POINTER(U))(1,C.byref(fbo));gl('glDeleteTextures',None,I,C.POINTER(U))(1,C.byref(texture))
    for sampler,unit in samplers.values():gl('glDeleteTextures',None,I,C.POINTER(U))(1,C.byref(sampler))
    print('FINITE:',spec.get('name','raster'),len(spec['frames']),coverage)
for item in json.load(sys.stdin):
    program=create_program();shaders=[]
    for stage,kind in [('vertex',0x8b31),('fragment',0x8b30)]:
        shader=create(kind);code=C.c_char_p(item[stage].encode());source(shader,1,C.byref(code),None);compile_shader(shader)
        ok=I();shader_status(shader,0x8b81,C.byref(ok))
        if not ok.value:
            message=C.create_string_buffer(16000);shader_log(shader,len(message),None,message)
            sys.exit(f"{item['name']} {stage}: {message.value.decode()}")
        attach(program,shader);shaders.append(shader)
    link(program);ok=I();program_status(program,0x8b82,C.byref(ok))
    if not ok.value:
        message=C.create_string_buffer(16000);program_log(program,len(message),None,message)
        sys.exit(f"{item['name']} link: {message.value.decode()}")
    if 'raster' in item:raster(program,item['raster'])
    for shader in shaders:delete_shader(shader)
    delete_program(program)
    print('PASS:',item['name'])
