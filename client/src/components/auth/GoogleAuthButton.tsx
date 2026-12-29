import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { signInWithPopup } from "firebase/auth";
import { isAxiosError } from "axios";
import { FcGoogle } from "react-icons/fc";
import { LoaderCircle } from "lucide-react";

import type { AppDispatch } from "@/redux/store";
import { auth, provider } from "@/lib/firebase";
import api from "@/lib/axios";
import { setUser } from "@/redux/authSlice";
import { Button } from "@/components/ui/button";

interface GoogleAuthButtonProps {
  onError?: (message: string) => void;
  label?: string;
}

/**
 * Shared Google authentication button reusing the existing Firebase +
 * session-cookie flow (`/api/auth/google`).
 */
export default function GoogleAuthButton({
  onError,
  label = "Continue with Google",
}: GoogleAuthButtonProps) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState("");

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setLocalError("");
      onError?.("");

      const result = await signInWithPopup(auth, provider);
      const firebaseToken = await result.user.getIdToken();
      const { data } = await api.post("/api/auth/google", { firebaseToken });

      dispatch(setUser(data.user));
      navigate("/home", { replace: true });
    } catch (err) {
      let message = "Google login failed. Please try again.";
      if (isAxiosError(err)) {
        console.error(err.response?.data || err.message);
        message = err.response?.data?.message || message;
      }

      if (onError) {
        onError(message);
      } else {
        setLocalError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        onClick={handleGoogleLogin}
        disabled={loading}
        className="h-11 w-full gap-2.5 rounded-lg border-neutral-300 bg-white text-sm font-medium text-neutral-900 shadow-none transition-colors hover:bg-neutral-50 hover:text-neutral-900"
      >
        {loading ? (
          <LoaderCircle className="h-4 w-4 animate-spin text-neutral-600" />
        ) : (
          <FcGoogle className="h-4 w-4" />
        )}
        {loading ? "Signing in..." : label}
      </Button>

      {!onError && localError && (
        <p className="text-center text-xs text-red-600" role="alert">
          {localError}
        </p>
      )}
    </div>
  );
}
