"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from "@/components/ui/sidebar";
import { AppSearch } from "@/components/app-search";
import { BrandLogo, isNavItemActive, navGroups } from "@/components/app-shared";
import { CustomTrigger } from "@/components/custom-trigger";
import { LatestChange } from "@/components/latest-change";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import { SettingsIcon } from "lucide-react";

interface AppSidebarProps {
	onOpenSearch?: () => void;
}

export function AppSidebar({ onOpenSearch }: AppSidebarProps) {
	const pathname = usePathname();

	return (
		<Sidebar className="bg-background no-print" collapsible="offcanvas" variant="sidebar">
			<SidebarHeader className="flex h-(--app-header-height,3rem) flex-row items-center justify-between border-b px-3.5">
				<BrandLogo />
				<CustomTrigger place="sidebar" />
			</SidebarHeader>

			<SidebarContent className="gap-0">
				<div className="px-3 pt-3 pb-1">
					<AppSearch onOpenSearch={onOpenSearch} />
				</div>

				{navGroups.map((group) => (
					<SidebarGroup key={group.title} className="py-1.5">
						<SidebarGroupLabel className="text-[11px] uppercase tracking-wider text-muted-foreground/80">
							{group.title}
						</SidebarGroupLabel>
						<SidebarMenu>
							{group.items.map((item) => {
								const Icon = item.icon;
								const active = isNavItemActive(pathname, item.href);
								return (
									<SidebarMenuItem key={item.href}>
										<SidebarMenuButton
											isActive={active}
											render={<Link href={item.href} />}
											tooltip={item.label}
										>
											<Icon className="size-4 shrink-0" />
											<span className="truncate">{item.label}</span>
										</SidebarMenuButton>
									</SidebarMenuItem>
								);
							})}
						</SidebarMenu>
					</SidebarGroup>
				))}
			</SidebarContent>

			<SidebarFooter className="border-t p-3 gap-2.5">
				<LatestChange />
				<div className="flex items-center justify-between gap-2 px-1">
					<ThemeSwitcher />
					<span className="truncate text-[11px] font-mono text-muted-foreground">
						Goth Machhi
					</span>
					<Button
						variant="ghost"
						size="icon-sm"
						className="text-muted-foreground"
						aria-label="System Settings"
						nativeButton={false}
						render={<Link href="/settings" />}
					>
						<SettingsIcon className="size-4" />
					</Button>
				</div>
			</SidebarFooter>
		</Sidebar>
	);
}
