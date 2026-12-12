import { useState, type FormEvent } from 'react';
import { ApiError } from '../api';
import { Modal } from './Modal';

interface Props {
  onEntrar: (email: string, password: string) => Promise<unknown>;
  onCerrar: () => void;
}

export function ModalLogin({ onEntrar, onCerrar }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await onEntrar(email.trim(), password);
      onCerrar();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 0
            ? 'Sin conexión con el servidor. Intente nuevamente cuando tenga red.'
            : err.status === 429
              ? 'Demasiados intentos. Espere unos minutos.'
              : err.status === 400
                ? 'Ingrese un correo válido y su contraseña.'
                : err.message,
        );
      } else {
        setError('No se pudo iniciar sesión.');
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Acceso coordinador" onCerrar={onCerrar}>
      <form onSubmit={enviar} className="space-y-4" noValidate>
        <p className="text-sm text-tinta-2">
          Solo los coordinadores pueden guardar planes oficiales y cambiar el estado de las obras.
        </p>
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold">
            Correo <span className="text-critico" aria-hidden="true">*</span>
          </label>
          <input
            id="login-email"
            data-autofocus
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="campo"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold">
            Contraseña <span className="text-critico" aria-hidden="true">*</span>
          </label>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="campo"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-semibold text-critico">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={enviando || !email || !password}
          className="h-10 w-full rounded-md bg-tinta text-sm font-semibold text-white hover:bg-[#1e293b] disabled:bg-inhabilitado"
        >
          {enviando ? 'Verificando…' : 'Ingresar'}
        </button>
      </form>
    </Modal>
  );
}
