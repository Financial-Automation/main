import * as React from "react";
import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ZeroClearInputProps
  extends Omit<React.ComponentProps<"input">, "value" | "onChange"> {
  value: string | number | undefined | null;
  onChangeValue: (val: string, num: number) => void;
  allowDecimals?: boolean;
  min?: number;
  max?: number;
  defaultZeroValue?: string;
}

export const ZeroClearInput = React.forwardRef<HTMLInputElement, ZeroClearInputProps>(
  (
    {
      value,
      onChangeValue,
      allowDecimals = true,
      min,
      max,
      defaultZeroValue = "0",
      className,
      placeholder = "0",
      onFocus,
      onClick,
      onBlur,
      ...props
    },
    ref
  ) => {
    const formatValue = (v: string | number | undefined | null) => {
      if (v === undefined || v === null || v === "") return defaultZeroValue;
      return String(v);
    };

    const [displayVal, setDisplayVal] = useState<string>(() => formatValue(value));
    const isFocusedRef = useRef(false);

    useEffect(() => {
      if (!isFocusedRef.current) {
        setDisplayVal(formatValue(value));
      }
    }, [value, defaultZeroValue]);

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true;
      if (displayVal === "0" || displayVal === "0.00" || displayVal === defaultZeroValue) {
        setDisplayVal("");
      } else {
        e.target.select();
      }
      onFocus?.(e);
    };

    const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
      if (displayVal === "0" || displayVal === "0.00" || displayVal === defaultZeroValue) {
        setDisplayVal("");
      }
      onClick?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false;
      const trimmed = displayVal.trim();
      if (!trimmed || isNaN(Number(trimmed))) {
        setDisplayVal(defaultZeroValue);
        const defNum = parseFloat(defaultZeroValue) || 0;
        onChangeValue(defaultZeroValue, defNum);
      } else {
        let num = parseFloat(trimmed) || 0;
        if (min !== undefined && num < min) num = min;
        if (max !== undefined && num > max) num = max;
        const strVal = String(num);
        setDisplayVal(strVal);
        onChangeValue(strVal, num);
      }
      onBlur?.(e);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.trim();
      const regex = allowDecimals ? /^\d*\.?\d*$/ : /^\d*$/;
      if (raw === "" || regex.test(raw)) {
        setDisplayVal(raw);
        const num = raw === "" ? 0 : parseFloat(raw) || 0;
        onChangeValue(raw, num);
      }
    };

    return (
      <Input
        ref={ref}
        type="text"
        inputMode={allowDecimals ? "decimal" : "numeric"}
        value={displayVal}
        placeholder={placeholder}
        onFocus={handleFocus}
        onClick={handleClick}
        onBlur={handleBlur}
        onChange={handleChange}
        onWheel={(e) => (e.target as HTMLElement).blur()}
        className={cn(
          "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
          className
        )}
        {...props}
      />
    );
  }
);

ZeroClearInput.displayName = "ZeroClearInput";
