import { z } from 'zod';
import type { GenerateInput, LlmProvider } from './base.provider.js';

export class MockLlmProvider implements LlmProvider {
  readonly name = 'mock';

  async generateStructured<TOutput>(
    input: GenerateInput<unknown>,
    schema: z.ZodType<TOutput>,
  ): Promise<TOutput> {
    const mockData = {
      matchSummary: 'Partida analizada. Área principal de mejora: visión y conversión macro.',
      topMistakes: [
        {
          title: 'Baja visión en fases de riesgo',
          whyItMatters: 'Sin información, tus decisiones de avance son peligrosas',
          action: 'Coloca ward defensivo antes de avanzar en side lane',
        },
      ],
      topStrengths: [
        {
          title: 'Daño consistente en teamfights',
          whyItMatters: 'Tu contribución ofensiva es sólida',
        },
      ],
      nextGameFocus: [
        'Coloca ward antes de empujar sin info de jungla',
        'Evalúa objetivo tras pick favorable',
      ],
    };
    return schema.parse(mockData);
  }
}
