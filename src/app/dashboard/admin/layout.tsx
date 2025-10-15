
'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  GraduationCap,
  LogOut,
  Users,
  ShieldCheck,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { useUser, WithId } from '@/firebase';
import { useContext, useEffect, useMemo } from 'react';
import { UsersContext } from '@/context/UsersContext';
import { User } from '@/lib/mock-data';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const { users, loading: usersLoading } = useContext(UsersContext);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [user, isUserLoading, router]);

  const adminUser = useMemo(() => {
    if (!user) return null;
    // Special case for the hardcoded admin user
    if (user.email === 'rox17jacome@gmail.com') {
      return {
        id: user.uid,
        name: 'Administrador',
        email: user.email,
        role: 'administrador',
        status: 'active',
      } as WithId<User>;
    }
    return users.find((u: WithId<User>) => u.id === user?.uid);
  }, [user, users]);

  const menuItems = [
    { href: '/dashboard/admin/users', icon: <Users />, label: 'Gestionar usuarios', tooltip: 'Gestionar usuarios' },
    { href: '/dashboard/admin/students', icon: <ShieldCheck />, label: 'Activar estudiantes', tooltip: 'Activar estudiantes' },
  ]

  const UserProfile = () => {
    if (isUserLoading || usersLoading || !adminUser) {
      return (
        <div className="flex items-center gap-3 p-2">
          <div className="h-9 w-9 rounded-full bg-muted animate-pulse"></div>
          <div className="flex flex-col gap-1">
            <div className="h-4 w-24 rounded-md bg-muted animate-pulse"></div>
            <div className="h-3 w-20 rounded-md bg-muted animate-pulse"></div>
          </div>
        </div>
      );
    }

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="h-auto w-full justify-start gap-3 p-2">
            <Avatar className="h-9 w-9">
              <AvatarImage src={user?.photoURL || ""} alt={adminUser.name} data-ai-hint="user avatar" />
              <AvatarFallback>{adminUser.name?.charAt(0) || 'A'}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col items-start text-left">
              <p className="font-medium capitalize">{adminUser.role}</p>
              <p className="text-xs text-muted-foreground">{adminUser.email}</p>
            </div>
            <ChevronDown className="ml-auto h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56 mb-2" align="end">
          <DropdownMenuLabel>Mi cuenta</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            <LogOut className="mr-2 h-4 w-4" />
            <Link href="/login">Cerrar sesión</Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  
  if (isUserLoading || usersLoading) {
      return (
        <div className="flex h-screen w-full items-center justify-center">
            <GraduationCap className="h-12 w-12 animate-pulse text-primary" />
        </div>
    );
  }


  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="p-4">
          <Link href="/dashboard/admin/users" className="flex items-center gap-3">
            <div className="rounded-lg bg-destructive p-2 text-destructive-foreground">
              <GraduationCap className="h-7 w-7" />
            </div>
            <span className="text-lg font-semibold">Portal del administrador</span>
          </Link>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            {menuItems.map((item) => (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton href={item.href} tooltip={item.tooltip} isActive={pathname.startsWith(item.href)}>
                  {item.icon}
                  <span>{item.label}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter className="p-4">
          <UserProfile />
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="flex flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-background/80 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-4">
            <SidebarTrigger className="md:hidden" />
            <h1 className="text-xl font-semibold">Panel de administrador</h1>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-4 sm:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
