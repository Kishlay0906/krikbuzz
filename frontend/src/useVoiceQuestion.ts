import { useEffect, useRef, useState } from "react";

type Mic = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;

  onresult: (event: {
    results: SpeechRecognitionResultList;
  }) => void;

  onerror: (event: {
    error: string;
  }) => void;

  onend: () => void;

  start(): void;
  abort(): void;
};

const browser = window as Window & {
  SpeechRecognition?: new () => Mic;
  webkitSpeechRecognition?: new () => Mic;
};

const Recognition =
  browser.SpeechRecognition ??
  browser.webkitSpeechRecognition;

export function useVoiceQuestion(
  onText: (text: string) => void,
  setError: (message: string) => void
) {
  const [listening, setListening] = useState(false);

  const cancel = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cancel.current?.();
    };
  }, []);

  function toggle() {
    if (cancel.current) {
      cancel.current();
      setListening(false);
      return;
    }

    if (!Recognition) return;

    setError("");

    try {
      const mic = new Recognition();

      mic.lang = "en-IN";
      mic.continuous = false;
      mic.interimResults = false;

      const timer = window.setTimeout(
        () => finish("Voice input timed out. Try again."),
        20000
      );

      function stop() {
        cancel.current = null;
        window.clearTimeout(timer);
        mic.abort();
      }

      function finish(message: string, text?: string) {
        if (cancel.current !== stop) return;

        stop();

        setListening(false);
        setError(message);

        if (text) {
          onText(text);
        }
      }

      cancel.current = stop;

      mic.onresult = event => {
        const text =
          event.results[0]?.[0]?.transcript.trim();

        if (text) {
          finish("", text);
        } else {
          finish("No speech detected. Try again.");
        }
      };

      mic.onerror = event => {
        if (
          ["not-allowed", "service-not-allowed"].includes(
            event.error
          )
        ) {
          finish(
            "Microphone access blocked. Allow it in site settings or type your question."
          );
        } else if (event.error === "no-speech") {
          finish("No speech detected. Try again.");
        } else {
          finish(
            "Voice input unavailable. Try again or type your question."
          );
        }
      };

      mic.onend = () => {
        finish("No speech detected. Try again.");
      };

      setListening(true);

      mic.start();
    } catch {
      cancel.current?.();

      setListening(false);

      setError(
        "Could not start the microphone. Type your question instead."
      );
    }
  }

  return {
    supported: Boolean(Recognition),
    listening,
    toggle
  };
}