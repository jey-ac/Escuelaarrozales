
'use client';

import { useState, useMemo, useContext } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Grade, BimesterGrade, calculateBimesterScore, getAverage } from '@/lib/mock-data';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { File, Sheet, Sparkles, Wand } from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { GradesContext } from '@/context/GradesContext';
import { CoursesContext } from '@/context/CoursesContext';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { StudentsContext } from '@/context/StudentsContext';
import { UsersContext } from '@/context/UsersContext';
import { doc } from 'firebase/firestore';
import { StudentPerformanceInput, StudentPerformanceOutput, summarizeStudentPerformance } from '@/ai/flows/summarize-performance';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';

declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: any) => jsPDF;
  }
}

type GradeAssignment = {
  courseIds: string[];
}

type GradeWithCourseInfo = Omit<Grade, 'id'> & {
    id: string; // Course ID becomes the unique key here
    courseName?: string;
    teacher?: string;
    average: number;
}

const emptyBimester: BimesterGrade = { actividades: 0, parcial: 0, examen: 0 };
const emptyGrade: Omit<Grade, 'id' | 'studentId' | 'courseId' | 'year'> = {
    bimestre1: emptyBimester,
    bimestre2: emptyBimester,
    bimestre3: emptyBimester,
    bimestre4: emptyBimester,
};


export default function StudentDashboard() {
  const { user } = useUser();
  const { grades } = useContext(GradesContext);
  const { courses } = useContext(CoursesContext);
  const { students } = useContext(StudentsContext);
  const { users } = useContext(UsersContext);
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const student = useMemo(() => students.find(s => s.id === user?.uid), [user, students]);

  const gradeAssignmentRef = useMemoFirebase(() => {
    if (!firestore || !student?.grade) return null;
    return doc(firestore, 'gradeAssignments', student.grade);
  }, [firestore, student?.grade]);

  const { data: gradeAssignmentData } = useDoc<GradeAssignment>(gradeAssignmentRef);

  const studentCourses = useMemo(() => {
    if (!gradeAssignmentData || !courses) return [];
    const courseIds = gradeAssignmentData.courseIds || [];
    return courses.filter(c => courseIds.includes(c.id));
  }, [gradeAssignmentData, courses]);

  const [selectedYear, setSelectedYear] = useState('2025');
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [selectedBimester, setSelectedBimester] = useState('all');
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summaryContent, setSummaryContent] = useState<StudentPerformanceOutput | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);

  const combinedData: GradeWithCourseInfo[] = useMemo(() => {
    if (!student) return [];

    const studentGradesForYear = grades.filter(g => g.studentId === student.id && g.year && g.year.toString() === selectedYear);

    return studentCourses.map(course => {
        const gradeData = studentGradesForYear.find(g => g.courseId === course.id);
        const gradeDetails = gradeData || emptyGrade;
        
        // This is a simplification. In a real app, teacher assignment would be more complex.
        const teacher = users.find(u => u.role === 'profesor');
        const average = getAverage(gradeDetails);

        return {
            ...gradeDetails,
            id: course.id, // Use course id as key
            studentId: student.id,
            courseId: course.id,
            year: parseInt(selectedYear),
            courseName: course?.name,
            teacher: teacher?.name || 'No asignado',
            average,
        }
    })
  }, [student, studentCourses, grades, users, selectedYear]);


  const filteredData = useMemo(() => {
    if (selectedCourse === 'all') {
      return combinedData;
    }
    return combinedData.filter(data => data.courseId === selectedCourse);
  }, [selectedCourse, combinedData]);

  const getCardDescription = () => {
    const courseName = selectedCourse === 'all' ? 'todos los cursos' : courses.find(c => c.id === selectedCourse)?.name;
    const year = selectedYear;
    if (selectedBimester === 'all') {
      return `Viendo el resumen anual para ${courseName} del año ${year}.`
    }
    return `Desglose de notas para el ${selectedBimester.replace('bimestre', 'Bimestre ')} en ${courseName} del año ${year}.`
  }
  
  const handleGenerateSummary = async () => {
    if (!student || combinedData.length === 0) {
      toast({
        variant: "destructive",
        title: "Sin datos",
        description: "No hay calificaciones registradas para generar un resumen.",
      });
      return;
    }

    setIsSummaryOpen(true);
    setIsSummaryLoading(true);
    setSummaryContent(null);
    
    const isBimesterValid = (b?: BimesterGrade) => b && (b.actividades > 0 || b.parcial > 0 || b.examen > 0);

    const gradesForAI = combinedData.map(grade => {
        const courseGrade: any = { courseName: grade.courseName };
        if (isBimesterValid(grade.bimestre1)) courseGrade.bimestre1 = grade.bimestre1;
        if (isBimesterValid(grade.bimestre2)) courseGrade.bimestre2 = grade.bimestre2;
        if (isBimesterValid(grade.bimestre3)) courseGrade.bimestre3 = grade.bimestre3;
        if (isBimesterValid(grade.bimestre4)) courseGrade.bimestre4 = grade.bimestre4;
        return courseGrade;
    }).filter(g => Object.keys(g).length > 1); // Filter out courses with no valid bimesters

    if (gradesForAI.length === 0) {
      toast({
        variant: "destructive",
        title: "Sin datos",
        description: `No hay calificaciones ingresadas para ningún bimestre en el año ${selectedYear}.`,
      });
      setIsSummaryOpen(false);
      setIsSummaryLoading(false);
      return;
    }

    const performanceInput: StudentPerformanceInput = {
      studentName: student.name,
      grades: gradesForAI,
    };

    try {
      const summary = await summarizeStudentPerformance(performanceInput);
      setSummaryContent(summary);
    } catch (error) {
      console.error("Error generating summary:", error);
      toast({
        variant: "destructive",
        title: "Error de IA",
        description: "No se pudo generar el resumen de rendimiento.",
      });
      setIsSummaryOpen(false);
    } finally {
      setIsSummaryLoading(false);
    }
  };


  const handleExportPDF = () => {
    const doc = new jsPDF();
    doc.text(`Reporte de calificaciones - ${student?.name || ''} - ${selectedYear}`, 14, 16);
    doc.autoTable({
      startY: 20,
      head: [['Curso', 'Profesor', 'Bim. 1', 'Bim. 2', 'Bim. 3', 'Bim. 4', 'Prom. final']],
      body: filteredData.map(d => [
        d.courseName,
        d.teacher,
        calculateBimesterScore(d.bimestre1),
        calculateBimesterScore(d.bimestre2),
        calculateBimesterScore(d.bimestre3),
        calculateBimesterScore(d.bimestre4),
        d.average,
      ]),
    });
    doc.save(`calificaciones_${student?.name?.replace(' ', '_')}_${selectedYear}.pdf`);
  };

  const handleExportExcel = () => {
    const dataToExport = filteredData.map(d => ({
      'Curso': d.courseName,
      'Profesor': d.teacher,
      'Bimestre 1': calculateBimesterScore(d.bimestre1),
      'Bimestre 2': calculateBimesterScore(d.bimestre2),
      'Bimestre 3': calculateBimesterScore(d.bimestre3),
      'Bimestre 4': calculateBimesterScore(d.bimestre4),
      'Promedio final': d.average,
    }));
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Calificaciones ${selectedYear}`);
    XLSX.writeFile(workbook, `calificaciones_${student?.name?.replace(' ', '_')}_${selectedYear}.xlsx`);
  };

  if (!student) {
      return <div>Cargando perfil del estudiante...</div>
  }

  return (
    <div className="grid gap-6">
       <div className='mb-2 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4'>
        <div>
          <h2 className='text-2xl font-bold'>Mis calificaciones</h2>
          <p className='text-muted-foreground'>Viendo calificaciones para {student?.name}</p>
        </div>
        <div className='flex flex-col sm:flex-row gap-2 w-full sm:w-auto flex-wrap'>
           <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="w-full sm:w-[120px]">
                <SelectValue placeholder="Año" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2025">2025</SelectItem>
                <SelectItem value="2026">2026</SelectItem>
              </SelectContent>
            </Select>
           <Select value={selectedCourse} onValueChange={setSelectedCourse}>
                <SelectTrigger className="w-full sm:w-[180px]">
                    <SelectValue placeholder="Filtrar por curso" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Todos los cursos</SelectItem>
                    {studentCourses.map(course => (
                        <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
            <Select value={selectedBimester} onValueChange={setSelectedBimester}>
                <SelectTrigger className="w-full sm:w-[180px]">
                    <SelectValue placeholder="Filtrar por bimestre" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Todos los bimestres</SelectItem>
                    <SelectItem value="bimestre1">Bimestre 1</SelectItem>
                    <SelectItem value="bimestre2">Bimestre 2</SelectItem>
                    <SelectItem value="bimestre3">Bimestre 3</SelectItem>
                    <SelectItem value="bimestre4">Bimestre 4</SelectItem>
                </SelectContent>
            </Select>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto">Descargar reporte</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={handleExportPDF}>
                  <File className="mr-2 h-4 w-4" />
                  Exportar a PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleExportExcel}>
                  <Sheet className="mr-2 h-4 w-4" />
                  Exportar a excel
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
        </div>
      </div>
      <Card>
        <CardHeader className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <CardTitle>Resumen de calificaciones</CardTitle>
              <CardDescription>{getCardDescription()}</CardDescription>
            </div>
            <Button onClick={handleGenerateSummary}>
              <Sparkles className="mr-2 h-4 w-4" />
              Generar Resumen con IA
            </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                   {selectedBimester === 'all' ? (
                        <TableRow>
                            <TableHead>Curso</TableHead>
                            <TableHead className="text-center">Bim. 1</TableHead>
                            <TableHead className="text-center">Bim. 2</TableHead>
                            <TableHead className="text-center">Bim. 3</TableHead>
                            <TableHead className="text-center">Bim. 4</TableHead>
                            <TableHead className="text-center">Prom. final</TableHead>
                        </TableRow>
                   ) : (
                        <TableRow>
                            <TableHead>Curso</TableHead>
                            <TableHead className="text-center">Actividades (70pts)</TableHead>
                            <TableHead className="text-center">Parcial (10pts)</TableHead>
                            <TableHead className="text-center">Examen (20pts)</TableHead>
                            <TableHead className="text-center">Nota final bimestre</TableHead>
                        </TableRow>
                   )}
                </TableHeader>
                <TableBody>
                    {filteredData.length > 0 ? filteredData.map(data => {
                        const bimesterKey = selectedBimester as keyof typeof data;
                        const bimesterGrade = selectedBimester !== 'all' && typeof data[bimesterKey] === 'object' ? data[bimesterKey] as any : null;
                        const bimesterScore = bimesterGrade ? calculateBimesterScore(bimesterGrade) : 0;
                        return(
                            <TableRow key={data.courseId}>
                                <TableCell className="font-medium">
                                    <div>{data.courseName}</div>
                                    <div className='text-xs text-muted-foreground'>{data.teacher}</div>
                                </TableCell>

                                {selectedBimester === 'all' ? (
                                    <>
                                        <TableCell className="text-center">{calculateBimesterScore(data.bimestre1)}</TableCell>
                                        <TableCell className="text-center">{calculateBimesterScore(data.bimestre2)}</TableCell>
                                        <TableCell className="text-center">{calculateBimesterScore(data.bimestre3)}</TableCell>
                                        <TableCell className="text-center">{calculateBimesterScore(data.bimestre4)}</TableCell>
                                        <TableCell className="text-center">
                                            <Badge variant={data.average >= 80 ? 'default' : data.average >= 60 ? 'secondary' : 'destructive'} 
                                                className={`text-base ${data.average >= 80 ? 'bg-green-500 hover:bg-green-600' : data.average < 60 ? '' : 'bg-yellow-500 text-black hover:bg-yellow-600'}`}>
                                                {data.average}
                                            </Badge>
                                        </TableCell>
                                    </>
                                ) : (
                                    <>
                                        <TableCell className="text-center">{bimesterGrade?.actividades || 0}</TableCell>
                                        <TableCell className="text-center">{bimesterGrade?.parcial || 0}</TableCell>
                                        <TableCell className="text-center">{bimesterGrade?.examen || 0}</TableCell>
                                        <TableCell className="text-center">
                                            <Badge variant={bimesterScore >= 80 ? 'default' : bimesterScore >= 60 ? 'secondary' : 'destructive'} 
                                                className={`text-base ${bimesterScore >= 80 ? 'bg-green-500 hover:bg-green-600' : bimesterScore < 60 ? '' : 'bg-yellow-500 text-black hover:bg-yellow-600'}`}>
                                                {bimesterScore}
                                            </Badge>
                                        </TableCell>
                                    </>
                                )}
                            </TableRow>
                        )
                    }) : (
                        <TableRow>
                            <TableCell colSpan={selectedBimester === 'all' ? 6 : 5} className="text-center text-muted-foreground">
                                No hay calificaciones para mostrar en el año {selectedYear}.
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
          </div>
        </CardContent>
        </Card>
        <SummaryDialog
            isOpen={isSummaryOpen}
            onClose={() => setIsSummaryOpen(false)}
            summary={summaryContent}
            studentName={student.name}
            isLoading={isSummaryLoading}
        />
    </div>
  );
}


function SummaryDialog({ isOpen, onClose, summary, studentName, isLoading }: { isOpen: boolean, onClose: () => void, summary: StudentPerformanceOutput | null, studentName?: string, isLoading: boolean }) {
  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand />
            Resumen de rendimiento de {studentName}
          </DialogTitle>
          <DialogDescription>
            Este resumen fue generado por IA. Úsalo como una guía y no como una evaluación definitiva.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4 max-h-[60vh] overflow-y-auto pr-4">
          {isLoading ? (
            <div className="space-y-4">
                <Skeleton className="h-4 w-1/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                 <Skeleton className="h-4 w-1/3 mt-4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
            </div>
          ) : summary ? (
            <>
              <div>
                <h3 className="font-semibold mb-2">Resumen general</h3>
                <p className="text-sm text-muted-foreground">{summary.summary}</p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Puntos fuertes</h3>
                <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                  {summary.strengths.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Áreas de mejora</h3>
                <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                  {summary.areasForImprovement.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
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
