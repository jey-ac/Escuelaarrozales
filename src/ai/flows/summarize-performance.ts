'use server';
/**
 * @fileOverview Flow de IA para resumir el rendimiento académico de un estudiante.
 *
 * - summarizeStudentPerformance - Una función que genera un resumen del rendimiento.
 * - StudentPerformanceInput - El tipo de entrada para la función.
 * - StudentPerformanceOutput - El tipo de salida para la función.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const bimesterSchema = z.object({
  actividades: z.number().describe('Puntos obtenidos en actividades (sobre 70).'),
  parcial: z.number().describe('Puntos obtenidos en el examen parcial (sobre 10).'),
  examen: z.number().describe('Puntos obtenidos en el examen final del bimestre (sobre 20).'),
});

const StudentPerformanceInputSchema = z.object({
  studentName: z.string().describe('El nombre del estudiante.'),
  grades: z.array(z.object({
    courseName: z.string().describe('El nombre del curso.'),
    bimestre1: bimesterSchema.optional(),
    bimestre2: bimesterSchema.optional(),
    bimestre3: bimesterSchema.optional(),
    bimestre4: bimesterSchema.optional(),
  })).describe('Una lista de las calificaciones detalladas del estudiante en diferentes cursos y bimestres. Solo se incluirán los bimestres con notas ingresadas.'),
});

export type StudentPerformanceInput = z.infer<typeof StudentPerformanceInputSchema>;

const StudentPerformanceOutputSchema = z.object({
  summary: z.string().describe('Un resumen bien estructurado y perspicaz del rendimiento académico del estudiante, en español.'),
  strengths: z.array(z.string()).describe('Una lista de las fortalezas académicas del estudiante.'),
  areasForImprovement: z.array(z.string()).describe('Una lista de áreas donde el estudiante puede mejorar.'),
});

export type StudentPerformanceOutput = z.infer<typeof StudentPerformanceOutputSchema>;

export async function summarizeStudentPerformance(input: StudentPerformanceInput): Promise<StudentPerformanceOutput> {
  return summarizePerformanceFlow(input);
}

const prompt = ai.definePrompt({
  name: 'summarizePerformancePrompt',
  input: { schema: StudentPerformanceInputSchema },
  output: { schema: StudentPerformanceOutputSchema },
  prompt: `
    Eres un asesor académico experimentado en una escuela primaria. Tu tarea es analizar el rendimiento de un estudiante basándote en sus calificaciones detalladas por bimestre y proporcionar un resumen útil, perspicaz y alentador en español.

    Analiza los siguientes datos para el estudiante: {{{studentName}}}
    
    Calificaciones detalladas por curso y bimestre (SOLO se muestran los bimestres con notas ingresadas):
    {{#each grades}}
    - Curso: {{{courseName}}}
      {{#if bimestre1}}
      - Bimestre 1: Actividades: {{bimestre1.actividades}}, Parcial: {{bimestre1.parcial}}, Examen: {{bimestre1.examen}} -> Total: {{bimestre1.total}}
      {{/if}}
      {{#if bimestre2}}
      - Bimestre 2: Actividades: {{bimestre2.actividades}}, Parcial: {{bimestre2.parcial}}, Examen: {{bimestre2.total}}
      {{/if}}
      {{#if bimestre3}}
      - Bimestre 3: Actividades: {{bimestre3.actividades}}, Parcial: {{bimestre3.parcial}}, Examen: {{bimestre3.total}}
      {{/if}}
      {{#if bimestre4}}
      - Bimestre 4: Actividades: {{bimestre4.actividades}}, Parcial: {{bimestre4.parcial}}, Examen: {{bimestre4.total}}
      {{/if}}
    {{/each}}

    Basado en estos datos detallados, genera un resumen de su rendimiento.
    - El resumen debe ser objetivo pero constructivo, analizando la consistencia o variaciones a lo largo de los bimestres para los que se proveyeron datos.
    - Identifica claramente las fortalezas del estudiante, no solo en las materias con mejores promedios, sino también si muestra consistencia o mejora en ciertos tipos de evaluación (actividades, exámenes).
    - Identifica las áreas de mejora, señalando materias o bimestres específicos con bajo rendimiento.
    - Si no se proveen notas para algunos bimestres, NO los menciones. Basa tu análisis únicamente en la información disponible.
    - El tono debe ser de apoyo, no punitivo.
    - La salida debe estar completamente en español.
  `,
});

const summarizePerformanceFlow = ai.defineFlow(
  {
    name: 'summarizePerformanceFlow',
    inputSchema: StudentPerformanceInputSchema,
    outputSchema: StudentPerformanceOutputSchema,
  },
  async (input) => {
    // Pre-calculate totals for each bimester that exists
    const processedGrades = input.grades.map(grade => {
        const calculateTotal = (b?: z.infer<typeof bimesterSchema>) => b ? b.actividades + b.parcial + b.examen : 0;
        
        const newGrade: any = { courseName: grade.courseName };
        if(grade.bimestre1) {
            newGrade.bimestre1 = { ...grade.bimestre1, total: calculateTotal(grade.bimestre1) }
        }
        if(grade.bimestre2) {
            newGrade.bimestre2 = { ...grade.bimestre2, total: calculateTotal(grade.bimestre2) }
        }
        if(grade.bimestre3) {
            newGrade.bimestre3 = { ...grade.bimestre3, total: calculateTotal(grade.bimestre3) }
        }
        if(grade.bimestre4) {
            newGrade.bimestre4 = { ...grade.bimestre4, total: calculateTotal(grade.bimestre4) }
        }
        return newGrade;
    });

    const processedInput = { ...input, grades: processedGrades };

    const { output } = await prompt(processedInput);
    
    if (!output) {
        throw new Error('La IA no pudo generar un resumen.');
    }
    return output;
  }
);
