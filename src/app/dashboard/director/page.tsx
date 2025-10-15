
'use client'

import { Bell, BookOpen, Users, UserCheck, Sparkles } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getAverage } from '@/lib/mock-data';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  ChartConfig,
} from '@/components/ui/chart';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useContext, useMemo, useState } from 'react';
import { GradesContext } from '@/context/GradesContext';
import { StudentsContext } from '@/context/StudentsContext';
import { CoursesContext } from '@/context/CoursesContext';
import { NotificationsContext } from '@/context/NotificationsContext';
import { AttendanceContext } from '@/context/AttendanceContext';
import { DayAttendanceInput, DayAttendanceOutput, summarizeDayAttendance } from '@/ai/flows/summarize-attendance';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { es } from 'date-fns/locale';

const chartConfig = {
  average: {
    label: 'Promedio',
    color: 'hsl(var(--primary))',
  },
  value: {
    label: 'Estudiantes',
  },
  studentCount: {
    label: 'Estudiantes',
    color: 'hsl(var(--chart-1))',
  },
} satisfies ChartConfig;

export default function DirectorPage() {

    const { grades } = useContext(GradesContext);
    const { students } = useContext(StudentsContext);
    const { courses } = useContext(CoursesContext);
    const { notifications } = useContext(NotificationsContext);
    const { dailyAttendances } = useContext(AttendanceContext);
    const [isSummaryOpen, setIsSummaryOpen] = useState(false);
    const [summaryContent, setSummaryContent] = useState<DayAttendanceOutput | null>(null);
    const [isSummaryLoading, setIsSummaryLoading] = useState(false);
    const { toast } = useToast();

    const totalStudents = students.length;
    const totalCourses = courses.length;

    const studentsByGrade: {[key: string]: number} = students.reduce((acc, student) => {
        acc[student.grade] = (acc[student.grade] || 0) + 1;
        return acc;
    }, {} as {[key: string]: number});

    const studentsByGradeData = Object.keys(studentsByGrade).map(grade => ({
        name: grade,
        value: studentsByGrade[grade]
    }));
    
    const gradeAverages = useMemo(() => courses.map(course => {
        const gradesForCourse = grades.filter(g => g.courseId === course.id);
        if (gradesForCourse.length === 0) return { name: course.name, average: 0 };
        
        const totalAverage = gradesForCourse.reduce((acc, grade) => acc + getAverage(grade), 0);
        return {
            name: course.name,
            average: Math.round(totalAverage / gradesForCourse.length),
        }
    }), [grades, courses]);

    const studentsPerCourse = useMemo(() => courses.map(course => {
      const studentCount = new Set(grades.filter(g => g.courseId === course.id).map(g => g.studentId)).size;
      return { name: course.name, studentCount };
    }), [grades, courses]);

    const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

    const handleGenerateAttendanceSummary = async () => {
        const todayString = format(new Date(), 'yyyy-MM-dd');
        const todaysAttendance = dailyAttendances.filter(att => att.date === todayString);

        if (todaysAttendance.length === 0) {
            toast({
                variant: 'destructive',
                title: 'Sin datos',
                description: 'No hay registros de asistencia para hoy.',
            });
            return;
        }

        setIsSummaryOpen(true);
        setIsSummaryLoading(true);
        setSummaryContent(null);
        
        // We'll generate a summary for the first attendance record of the day as an example
        const firstAttendance = todaysAttendance[0];
        const courseName = courses.find(c => c.id === firstAttendance.courseId)?.name || 'Curso Desconocido';
        
        const attendanceInput: DayAttendanceInput = {
            courseName: `General - ${courseName}`,
            date: todayString,
            records: todaysAttendance.flatMap(att => att.records.map(rec => ({
                studentName: students.find(s => s.id === rec.studentId)?.name || 'Desconocido',
                status: rec.status,
            }))),
        };

        try {
            const summary = await summarizeDayAttendance(attendanceInput);
            setSummaryContent(summary);
        } catch (error) {
            console.error("Error generating attendance summary:", error);
            toast({
                variant: "destructive",
                title: "Error de IA",
                description: "No se pudo generar el resumen de asistencia.",
            });
            setIsSummaryOpen(false);
        } finally {
            setIsSummaryLoading(false);
        }
    };


  return (
    <div className="grid gap-6">
       <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de estudiantes</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStudents}</div>
            <p className="text-xs text-muted-foreground mb-2">Estudiantes por grado</p>
             <ChartContainer config={chartConfig} className="h-[100px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={studentsByGradeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={40} strokeWidth={2}>
                      {studentsByGradeData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total de cursos</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalCourses}</div>
            <p className="text-xs text-muted-foreground mb-2">Estudiantes por curso</p>
            <ChartContainer config={chartConfig} className="h-[100px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studentsPerCourse} margin={{ top: 20, right: 0, left: 0, bottom: 0 }}>
                        <XAxis dataKey="name" tickLine={false} tickMargin={10} axisLine={false} tickFormatter={(value) => value.slice(0, 3)} />
                        <YAxis hide />
                        <ChartTooltip cursor={{ fill: 'hsl(var(--muted))' }} content={<ChartTooltipContent indicator="dot" />} />
                        <Bar dataKey="studentCount" fill="var(--color-studentCount)" radius={2} />
                    </BarChart>
                </ResponsiveContainer>
             </ChartContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Notificaciones</CardTitle>
            <Bell className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{notifications.length}</div>
            <p className="text-xs text-muted-foreground mb-2">Enviadas este año académico</p>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="h-8">Recientes</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {notifications.slice(0,3).map(notification => (
                        <TableRow key={notification.id}>
                            <TableCell className="py-1 truncate">{notification.title}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
            <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center justify-between">
                    Asistente de Dirección IA
                    <Sparkles className="h-4 w-4 text-muted-foreground" />
                </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col justify-center items-center h-full">
                <p className="text-xs text-muted-foreground text-center mb-4">
                    Genere un resumen de la asistencia de hoy en toda la escuela.
                </p>
                <Button onClick={handleGenerateAttendanceSummary} className="w-full">
                    <Sparkles className="mr-2 h-4 w-4" />
                    Resumen de Asistencia
                </Button>
            </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
           <CardHeader>
            <CardTitle>Rendimiento general por curso</CardTitle>
            <CardDescription>Promedio de calificaciones en todos los cursos.</CardDescription>
           </CardHeader>
          <CardContent>
             <ChartContainer config={chartConfig} className="h-[250px] w-full">
              <BarChart accessibilityLayer data={gradeAverages}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="name" tickLine={false} tickMargin={10} axisLine={false} />
                <YAxis domain={[50, 100]} />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent indicator="dot" />}
                />
                <Bar dataKey="average" fill="var(--color-average)" radius={4}>
                </Bar>
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
            <CardHeader>
                <CardTitle>Distribución de estudiantes</CardTitle>
                <CardDescription>Cantidad de estudiantes por grado.</CardDescription>
            </CardHeader>
            <CardContent>
                <ChartContainer config={chartConfig} className="h-[250px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={studentsByGradeData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={80} strokeWidth={2} paddingAngle={5}>
                        {studentsByGradeData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartContainer>
            </CardContent>
        </Card>
      </div>
      <AttendanceSummaryDialog
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        summary={summaryContent}
        isLoading={isSummaryLoading}
        courseName="General"
        date={new Date()}
    />
    </div>
  );
}


function AttendanceSummaryDialog({ isOpen, onClose, summary, isLoading, courseName, date }: { isOpen: boolean, onClose: () => void, summary: DayAttendanceOutput | null, isLoading: boolean, courseName?: string, date: Date }) {
  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles />
            Resumen de Asistencia
          </DialogTitle>
          <DialogDescription>
            Resumen para el curso {courseName} del {format(date, "PPP", { locale: es })}. Generado por IA.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto pr-4">
          {isLoading ? (
            <div className="space-y-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/3 mt-4" />
                <Skeleton className="h-4 w-full" />
                 <Skeleton className="h-4 w-1/4 mt-4" />
                <Skeleton className="h-4 w-full" />
            </div>
          ) : summary ? (
            <>
              <div>
                <h3 className="font-semibold mb-2">Resumen General</h3>
                <p className="text-sm text-muted-foreground">{summary.summary}</p>
              </div>
              {summary.absentStudents.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Estudiantes Ausentes</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    {summary.absentStudents.map((item, i) => <li key={`absent-${i}`}>{item}</li>)}
                  </ul>
                </div>
              )}
              {summary.lateStudents.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Estudiantes con Tardanza</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    {summary.lateStudents.map((item, i) => <li key={`late-${i}`}>{item}</li>)}
                  </ul>
                </div>
              )}
               {summary.suggestions.length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Sugerencias</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                    {summary.suggestions.map((item, i) => <li key={`sug-${i}`}>{item}</li>)}
                  </ul>
                </div>
              )}
            </>
          ) : (
             <p className="text-sm text-muted-foreground text-center">No se pudo cargar el resumen.</p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
