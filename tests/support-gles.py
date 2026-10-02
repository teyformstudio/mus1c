"""Compile/link actual Three.js shader sources with a headless GLES3 context."""
import ctypes as C
import json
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
    for shader in shaders:delete_shader(shader)
    delete_program(program)
    print('PASS:',item['name'])
