// Named aliases required by the design system; one implementation (AnimatedButton) behind both.
import type { ComponentProps } from "react";
import AnimatedButton from "@/components/common/AnimatedButton";

type P = Omit<ComponentProps<typeof AnimatedButton>, "variant">;
export const PrimaryButton = (p: P) => <AnimatedButton {...p} variant="primary" />;
export const SecondaryButton = (p: P) => <AnimatedButton {...p} variant="secondary" />;
