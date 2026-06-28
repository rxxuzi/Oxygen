import React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SelectOption {
    value: string;
    label: string;
    disabled?: boolean;
}

interface SelectProps {
    value: string;
    onValueChange: (value: string) => void;
    options: SelectOption[];
    placeholder?: string;
    disabled?: boolean;
    /** Extra classes for the trigger button. */
    className?: string;
    'aria-label'?: string;
}

/**
 * Fully styled, accessible dropdown built on Radix Select. Unlike a native
 * <select>, the popup list is rendered by us (in a portal), so it matches the
 * app's flat dark theme instead of falling back to the unstyleable OS menu.
 */
export function Select({
    value,
    onValueChange,
    options,
    placeholder,
    disabled,
    className,
    'aria-label': ariaLabel,
}: SelectProps) {
    return (
        <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
            <SelectPrimitive.Trigger
                aria-label={ariaLabel}
                className={cn(
                    'glass-input tactile group flex items-center justify-between gap-2 h-11 w-full rounded-lg px-4 text-sm text-white/85 outline-none',
                    'disabled:opacity-40 disabled:cursor-not-allowed data-[state=open]:border-blue-500/60',
                    className
                )}
            >
                <SelectPrimitive.Value placeholder={placeholder} />
                <SelectPrimitive.Icon asChild>
                    <ChevronDown className="w-4 h-4 shrink-0 text-white/40 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                </SelectPrimitive.Icon>
            </SelectPrimitive.Trigger>

            <SelectPrimitive.Portal>
                <SelectPrimitive.Content
                    position="popper"
                    sideOffset={6}
                    className={cn(
                        'glass-panel z-[10050] overflow-hidden rounded-lg p-1',
                        'min-w-[var(--radix-select-trigger-width)] max-h-[var(--radix-select-content-available-height)]',
                        'data-[state=open]:animate-in data-[state=closed]:animate-out',
                        'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
                        'data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95',
                        'data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1'
                    )}
                >
                    <SelectPrimitive.Viewport className="p-0.5">
                        {options.map((opt) => (
                            <SelectPrimitive.Item
                                key={opt.value}
                                value={opt.value}
                                disabled={opt.disabled}
                                className={cn(
                                    'relative flex items-center h-9 pl-3 pr-8 rounded-md text-[13px] text-white/70 cursor-pointer outline-none select-none',
                                    'transition-colors duration-100',
                                    'data-[highlighted]:bg-white/[0.07] data-[highlighted]:text-white',
                                    'data-[state=checked]:text-white data-[state=checked]:font-medium',
                                    'data-[disabled]:opacity-40 data-[disabled]:pointer-events-none'
                                )}
                            >
                                <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                                <SelectPrimitive.ItemIndicator className="absolute right-2.5 flex items-center">
                                    <Check className="w-3.5 h-3.5 text-blue-400" />
                                </SelectPrimitive.ItemIndicator>
                            </SelectPrimitive.Item>
                        ))}
                    </SelectPrimitive.Viewport>
                </SelectPrimitive.Content>
            </SelectPrimitive.Portal>
        </SelectPrimitive.Root>
    );
}
