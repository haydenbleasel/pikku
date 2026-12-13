import { ShaderLib } from "three";
import type {
  Material,
  WebGLProgramParametersWithUniforms,
  WebGLRenderer,
} from "three";

/**
 * Three's own programs for a matte thing, once a material has had its say
 * about them, which is the last thing done before they are drawn with.
 * Nothing is drawn: this is how a test reads what a material would have
 * the graphics card do.
 */
export const compiled = (
  material: Material
): WebGLProgramParametersWithUniforms => {
  // SAFETY: a material here reads the two programs and the uniforms, and
  // nothing else of what it is given.
  const program = {
    fragmentShader: ShaderLib.lambert.fragmentShader,
    uniforms: {},
    vertexShader: ShaderLib.lambert.vertexShader,
  } as WebGLProgramParametersWithUniforms;

  // SAFETY: no material here asks anything of what draws it.
  material.onBeforeCompile(program, {} as WebGLRenderer);

  return program;
};
