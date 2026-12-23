import { z } from "zod";

const credentials = {
  email: z.string().trim().toLowerCase().email(),
  password: z.string().regex(/\S/, "Password cannot be blank")
};

export const signupSchema = z
  .object({
    ...credentials,
    name: z.string().trim().min(1, "Name is required")
  })
  .strict();

export const loginSchema = z.object(credentials).strict();

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;