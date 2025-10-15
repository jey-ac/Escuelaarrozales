'use server';
/**
 * @fileOverview Flow de IA para resumir la asistencia de un día.
 *
 * - summarizeDayAttendance - Una función que genera un resumen de la asistencia.
 * - DayAttendanceInput - El tipo de entrada para la función.
 * - DayAttendanceOutput - El tipo de salida para la función.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const AttendanceRecordSchema = z.object({
  studentName: z.string().describe('El nombre del estudiante.'),
  status: z.enum(['presente', 'ausente', 'tardanza_justificada', 'tardanza_no_justificada']).describe('El estado de asistencia del estudiante.'),
});

const DayAttendanceInputSchema = z.object({
  courseName: z.string().describe('El nombre del curso.'),
  date: z.string().describe('La fecha de la asistencia en formato YYYY-MM-DD.'),
  records: z.array(AttendanceRecordSchema).describe('La lista de registros de asistencia para el día.'),
});

export type DayAttendanceInput = z.infer<typeof DayAttendanceInputSchema>;

const DayAttendanceOutputSchema = z.object({
  summary: z.string().describe('Un resumen conciso de la asistencia del día en español.'),
  absentStudents: z.array(z.string()).describe('Una lista de los nombres de los estudiantes que estuvieron ausentes.'),
  lateStudents: z.array(z.string()).describe('Una lista de los nombres de los estudiantes que llegaron tarde (justificada o no).'),
  suggestions: z.array(z.string()).describe('Una lista de sugerencias o acciones a tomar, como contactar a los padres.'),
});

export type DayAttendanceOutput = z.infer<typeof DayAttendanceOutputSchema>;

export async function summarizeDayAttendance(input: DayAttendanceInput): Promise<DayAttendanceOutput> {
  return summarizeAttendanceFlow(input);
}

const prompt = ai.definePrompt({
  name: 'summarizeAttendancePrompt',
  input: { schema: DayAttendanceInputSchema },
  output: { schema: DayAttendanceOutputSchema },
  prompt: `
    Eres un asistente de profesor para la escuela primaria. Tu tarea es analizar una lista de asistencia de un día específico y generar un resumen claro y útil en español.

    Analiza los siguientes datos de asistencia para el curso "{{courseName}}" en la fecha {{date}}:
    
    Registros de asistencia:
    {{#each records}}
    - Estudiante: {{{studentName}}}, Estado: {{{status}}}
    {{/each}}

    Basado en esta lista, genera:
    1.  Un resumen muy breve que indique el total de estudiantes, cuántos presentes, ausentes y tardanzas hubo.
    2.  Una lista con los nombres exactos de los estudiantes que estuvieron "ausente".
    3.  Una lista con los nombres exactos de los estudiantes con "tardanza_justificada" o "tardanza_no_justificada".
    4.  Una o dos sugerencias breves y prácticas. Por ejemplo, si hay ausencias, sugiere contactar a los padres. Si no hay incidencias, simplemente indica que fue un buen día.
    
    El tono debe ser informativo y profesional. La salida debe estar completamente en español.
  `,
});

const summarizeAttendanceFlow = ai.defineFlow(
  {
    name: 'summarizeAttendanceFlow',
    inputSchema: DayAttendanceInputSchema,
    outputSchema: DayAttendanceOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    
    if (!output) {
        throw new Error('La IA no pudo generar un resumen de asistencia.');
    }
    return output;
  }
);
