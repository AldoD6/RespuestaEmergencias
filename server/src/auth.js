// server/src/auth.js - JWT + Prisma

import bcryptjs from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "./prisma.js";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-key";
const JWT_EXPIRY = "7d";

/**
 * Registra un nuevo coordinador (uso interno, protegido)
 */
export async function registrarCoordinador(email, password, nombre) {
  const passwordHash = await bcryptjs.hash(password, 10);
  return prisma.usuario.create({
    data: {
      email,
      password_hash: passwordHash,
      nombre,
      rol: "coordinador"
    }
  });
}

/**
 * Login: valida credenciales y devuelve JWT
 */
export async function login(email, password) {
  const usuario = await prisma.usuario.findUnique({
    where: { email },
    select: { id: true, email: true, nombre: true, password_hash: true, rol: true }
  });

  if (!usuario || !(await bcryptjs.compare(password, usuario.password_hash))) {
    return null;
  }

  const token = jwt.sign(
    { sub: usuario.id, email: usuario.email, rol: usuario.rol },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY }
  );

  return { token, usuario: { id: usuario.id, email: usuario.email, nombre: usuario.nombre, rol: usuario.rol } };
}

/**
 * Middleware: valida JWT y adjunta usuario a req
 */
export function attachUser(req, res, next) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = { sub: decoded.sub, email: decoded.email, rol: decoded.rol };
    next();
  } catch (error) {
    res.status(401).json({ error: "Token inválido" });
  }
}

/**
 * Middleware: requiere usuario autenticado como coordinador
 */
export function requerirCoordinador(req, res, next) {
  if (!req.user || req.user.rol !== "coordinador") {
    return res.status(403).json({ error: "Acceso denegado - coordinador requerido" });
  }
  next();
}

/**
 * Middleware: requiere usuario autenticado
 */
export function requerirAutenticacion(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Autenticación requerida" });
  }
  next();
}
