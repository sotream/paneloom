import { useRef, type ComponentPropsWithRef, type KeyboardEvent } from "react";
import { IconButton } from "./IconButton.js";
import { CloseIcon, SearchIcon } from "./icons.js";

export type SearchFieldProps = Omit<ComponentPropsWithRef<"input">, "type" | "value" | "onChange" | "size"> & {
  value: string;
  onChange(value: string): void;
  /** The placeholder; it also names the field when no `aria-label` is given. */
  placeholder: string;
};

/**
 * A 32 px search field (Figma SearchField 856:6172): a leading `search` icon, the placeholder, and while it holds text a clear button "Clear search".
 * The clear button and Escape empty the field and keep the focus in it; Escape in an empty field does nothing. Its width is the container's.
 */
export function SearchField({ value, onChange, placeholder, className, onKeyDown, ref, ...rest }: SearchFieldProps) {
  const own = useRef<HTMLInputElement | null>(null);
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.key === "Escape" && value !== "") {
      e.preventDefault();
      e.stopPropagation();
      onChange("");
    }
  };
  return (
    <div role="search" className={["pl-search", className].filter(Boolean).join(" ")}>
      <SearchIcon className="pl-icon pl-search__icon" />
      <input
        aria-label={placeholder}
        autoComplete="off"
        spellCheck={false}
        {...rest}
        ref={(el) => {
          own.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        type="search"
        placeholder={placeholder}
        value={value}
        className="pl-textfield pl-t-control pl-search__input"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={key}
      />
      {value !== "" && (
        <span className="pl-search__clear">
          <IconButton
            icon={<CloseIcon />}
            aria-label="Clear search"
            // a press must not move the focus off the field; the click puts it back
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange("");
              own.current?.focus();
            }}
          />
        </span>
      )}
    </div>
  );
}
