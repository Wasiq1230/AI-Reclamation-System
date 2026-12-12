"use client";

import { useRef } from "react";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { SearchIcon } from "lucide-react";

interface AppSearchProps {
	onOpenSearch?: () => void;
}

export function AppSearch({ onOpenSearch }: AppSearchProps) {
	const groupRef = useRef<HTMLDivElement>(null);

	const triggerSearch = () => {
		if (onOpenSearch) {
			onOpenSearch();
		} else {
			window.dispatchEvent(new CustomEvent("ffc:open-search"));
		}
	};

	return (
		<InputGroup
			ref={groupRef}
			className="cursor-pointer"
			onClick={triggerSearch}
		>
			<InputGroupAddon align="inline-start" className="pl-1.75">
				<SearchIcon className="text-muted-foreground" />
			</InputGroupAddon>
			<InputGroupInput
				aria-label="Search valves, jobs, or certificates"
				name="q"
				placeholder="Search..."
				readOnly
				type="search"
				className="cursor-pointer"
				onFocus={(e) => {
					e.currentTarget.blur();
					triggerSearch();
				}}
			/>
			<InputGroupAddon align="inline-end">
				<KbdGroup>
					<Kbd>⌘</Kbd>
					<Kbd>K</Kbd>
				</KbdGroup>
			</InputGroupAddon>
		</InputGroup>
	);
}
