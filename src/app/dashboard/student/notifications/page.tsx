
'use client';

import { useContext, useMemo, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { GradesContext } from '@/context/GradesContext';
import { useUser, useFirestore } from '@/firebase';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { collection, query, where, getDocs, or, Timestamp } from 'firebase/firestore';
import { Notification } from '@/lib/mock-data';

export default function StudentNotificationsPage() {
  const { user } = useUser();
  const firestore = useFirestore();
  const { grades } = useContext(GradesContext);
  const [relevantNotifications, setRelevantNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    const fetchNotifications = async () => {
      if (!user || !firestore) return;

      const studentCourseIds = grades.filter(g => g.studentId === user.uid).map(g => g.courseId);
      const notificationsRef = collection(firestore, 'notifications');
      
      const conditions = [
        where('recipient.type', '==', 'all'),
        where('recipient.id', '==', user.uid)
      ];

      if (studentCourseIds.length > 0) {
        conditions.push(where('recipient.id', 'in', studentCourseIds));
      }
      
      const q = query(notificationsRef, or(...conditions));

      const querySnapshot = await getDocs(q);
      const fetched: any[] = [];
      querySnapshot.forEach((doc) => {
        fetched.push({ id: doc.id, ...doc.data() });
      });

      setRelevantNotifications(fetched.sort((a, b) => {
          const timeA = (a.createdAt as Timestamp)?.toDate()?.getTime() || 0;
          const timeB = (b.createdAt as Timestamp)?.toDate()?.getTime() || 0;
          return timeB - timeA;
      }));
    };

    fetchNotifications();
  }, [user, firestore, grades]);


  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Notificaciones</CardTitle>
          <CardDescription>
            Revisa todas las actualizaciones y mensajes de la escuela.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-4">
            {relevantNotifications.map((notification) => (
              <li key={notification.id} className="flex items-start gap-4 rounded-lg border bg-card p-4 text-card-foreground shadow-sm">
                <div className="mt-1 rounded-full bg-primary p-2 text-primary-foreground">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-semibold">{notification.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {notification.description}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {`enviado ${format(new Date(notification.date), "PPP 'a las' p", { locale: es })}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
