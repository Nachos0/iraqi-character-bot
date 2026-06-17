import { getInstalledModel } from './modelInstaller';

export type GenerateResult = {
  text: string;
  usedLocalModel: boolean;
};

export async function generateLocalReply(prompt: string): Promise<GenerateResult> {
  const model = await getInstalledModel();
  if (!model) {
    return {
      usedLocalModel: false,
      text: 'Model is not installed yet. Open the Model tab and install Gemma locally first.',
    };
  }

  return {
    usedLocalModel: false,
    text:
      'هسه الذاكرة والواجهة جاهزة، بس جسر Gemma المحلي بعده ما مربوط. الخطوة الجاية نركب Native LiteRT-LM bridge حتى أرد من الموديل نفسه مو من هذا الرد المؤقت.',
  };
}

export function getRuntimePromptPreview(prompt: string) {
  return prompt.slice(0, 3000);
}
