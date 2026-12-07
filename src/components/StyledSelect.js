
import React, { useEffect, useRef, useState } from "react";

export default function StyledSelect({
  id,
  label,
  value,
  options = [],
  onChange,
  placeholder = "Choose an option",
  disabled = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOption = options[selectedIndex];

  useEffect(() => {
    if (!isOpen) return;

    const focusIndex = selectedIndex >= 0 ? selectedIndex : 0;
    optionRefs.current[focusIndex]?.focus();
  }, [isOpen, selectedIndex]);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [isOpen]);

  const closeMenu = (returnFocus = false) => {
    setIsOpen(false);

    if (returnFocus) {
      triggerRef.current?.focus();
    }
  };

  const handleOptionKeyDown = (event, index) => {
    if (!options.length) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      optionRefs.current[(index + 1) % options.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      optionRefs.current[(index - 1 + options.length) % options.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      optionRefs.current[options.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
    }
  };

  return (
    <div
      className="styled-select"
      ref={rootRef}
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
      
        if (
          nextTarget &&
          !event.currentTarget.contains(nextTarget)
        ) {
          setIsOpen(false);
        }
      }}
    >
      <label id={`${id}-label`} htmlFor={`${id}-trigger`}>
        {label}
      </label>

      <button
        id={`${id}-trigger`}
        ref={triggerRef}
        className="styled-select-trigger"
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-options`}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setIsOpen(true);
          }
        }}
      >
        <span>{selectedOption?.label || placeholder}</span>
        <span className="styled-select-arrow" aria-hidden="true">
          ▾
        </span>
      </button>

      {isOpen && (
        <ul
          id={`${id}-options`}
          className="styled-select-options"
          role="listbox"
          aria-labelledby={`${id}-label`}
        >
          {options.length ? (
            options.map((option, index) => (
              <li key={option.value} role="none">
                <button
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  className="styled-select-option"
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  onClick={() => {
                    onChange(option.value);
                    closeMenu(true);
                  }}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                >
                  {option.label}
                </button>
              </li>
            ))
          ) : (
            <li className="styled-select-empty">No options available.</li>
          )}
        </ul>
      )}
    </div>
  );
}