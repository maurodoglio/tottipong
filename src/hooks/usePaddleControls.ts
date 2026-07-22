import { useEffect, useRef } from "react";
import type { Direction } from "../game/types";

const upwardKeys = new Set(["w", "arrowup"]);
const downwardKeys = new Set(["s", "arrowdown"]);

export function usePaddleControls(
  enabled: boolean,
  setDirection: (direction: Direction) => void,
) {
  const pressedKeys = useRef(new Set<string>());

  useEffect(() => {
    const updateDirection = () => {
      const movingUp = [...pressedKeys.current].some((key) =>
        upwardKeys.has(key),
      );
      const movingDown = [...pressedKeys.current].some((key) =>
        downwardKeys.has(key),
      );
      setDirection(movingUp === movingDown ? 0 : movingUp ? -1 : 1);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!enabled || (!upwardKeys.has(key) && !downwardKeys.has(key))) {
        return;
      }
      event.preventDefault();
      pressedKeys.current.add(key);
      updateDirection();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!upwardKeys.has(key) && !downwardKeys.has(key)) {
        return;
      }
      pressedKeys.current.delete(key);
      updateDirection();
    };

    const clearInput = () => {
      pressedKeys.current.clear();
      setDirection(0);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearInput);

    if (!enabled) {
      clearInput();
    }

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearInput);
      clearInput();
    };
  }, [enabled, setDirection]);
}

