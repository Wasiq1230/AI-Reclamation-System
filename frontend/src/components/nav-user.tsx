"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
	Avatar,
	AvatarFallback,
} from "@/components/ui/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	CpuIcon,
	LogOutIcon,
	SettingsIcon,
	ShieldAlertIcon,
	TablePropertiesIcon,
} from "lucide-react";
import { getStoredUser, removeAuthToken } from "@/lib/api";

export function NavUser() {
	const router = useRouter();
	const [user, setUser] = useState<any>(null);

	useEffect(() => {
		setUser(getStoredUser());
		const onAuthChanged = () => setUser(getStoredUser());
		window.addEventListener("auth-changed", onAuthChanged);
		return () => window.removeEventListener("auth-changed", onAuthChanged);
	}, []);

	const displayName = user?.full_name || user?.username || "Shop Engineer";
	const subtitle = user
		? `${user.role || "OPERATOR"}${user.employee_id ? ` · ${user.employee_id}` : ""}`
		: "Fauji Fertilizer Company";
	const initials = displayName
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part: string) => part[0]?.toUpperCase() || "")
		.join("") || "FF";

	const handleLogout = () => {
		removeAuthToken();
		router.push("/login");
	};

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label="Open account menu"
				render={
					<button
						type="button"
						className="rounded-full cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring"
					/>
				}
			>
				<Avatar className="size-8 border border-border">
					<AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
						{initials}
					</AvatarFallback>
				</Avatar>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-60">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="pointer-events-none flex items-center gap-2.5">
						<Avatar className="size-8 border border-border shrink-0">
							<AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
								{initials}
							</AvatarFallback>
						</Avatar>
						<div className="min-w-0">
							<div className="truncate font-medium text-foreground text-sm">
								{displayName}
							</div>
							<div className="truncate text-muted-foreground text-xs font-mono">
								{subtitle}
							</div>
						</div>
					</DropdownMenuLabel>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem onClick={() => router.push("/automation")}>
						<CpuIcon />
						Priority &amp; Copilot
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => router.push("/jobs")}>
						<TablePropertiesIcon />
						Master Register
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => router.push("/settings")}>
						<SettingsIcon />
						System Settings
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem onClick={() => router.push("/audit")}>
						<ShieldAlertIcon />
						Audit Logs
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem variant="destructive" onClick={handleLogout}>
						<LogOutIcon />
						Sign Out
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
