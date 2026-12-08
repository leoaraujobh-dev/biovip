import React, { useEffect, useState } from 'react';
import { normalizeHexColor, toSafeHexColor } from '../../utils/formatters';

export interface HexColorInputProps {
  /** Rótulo exibido ao lado do seletor (ex.: "Cor de Destaque"). */
  label: string;
  /** Valor hex atual (#RRGGBB). Vazio ('') significa "seguir o padrão". */
  value: string;
  /** Cor usada no seletor quando `value` está vazio (o padrão vigente). */
  defaultValue: string;
  /** Chamado com o hex normalizado (#RRGGBB) sempre que a cor muda. */
  onChange: (hex: string) => void;
  /** Quando true, exibe o botão "Padrão" que limpa o valor (volta a seguir o padrão). */
  allowClear?: boolean;
  /** Texto exibido quando `value` está vazio (padrão: "Auto"). */
  emptyLabel?: string;
  /** Título (tooltip) do controle. */
  title?: string;
}

/**
 * Seletor de cor com digitação de hex.
 *
 * Combina o seletor nativo de cor (`<input type="color">`) com um campo de texto
 * onde o usuário pode digitar o código hex diretamente (ex.: #FF6B35).
 *
 * - Digitar um hex válido (#RGB ou #RRGGBB) atualiza o seletor na hora.
 * - Mudar o seletor atualiza o texto na hora (sincronização nos dois sentidos).
 * - Hex inválido mostra borda vermelha e não é aplicado (o último valor válido é mantido).
 * - Com `allowClear`, o botão "Padrão" limpa o valor para seguir a cor padrão do tema.
 */
export function HexColorInput({
  label,
  value,
  defaultValue,
  onChange,
  allowClear = false,
  emptyLabel = 'Auto',
  title,
}: HexColorInputProps) {
  const resolvedHex = toSafeHexColor(normalizeHexColor(value) || undefined, toSafeHexColor(defaultValue, '#ffffff'));
  const [text, setText] = useState(value || resolvedHex);
  const [invalid, setInvalid] = useState(false);

  // Sincroniza o texto quando o valor muda por fora (ex.: seletor, presets, "Padrão")
  // ou quando a cor padrão muda (ex.: troca da cor de destaque do tema).
  useEffect(() => {
    setText(value || resolvedHex);
    setInvalid(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, resolvedHex]);

  const commitText = (raw: string) => {
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      setInvalid(false);
      setText(normalized);
      if (normalized !== value) onChange(normalized);
    } else if (raw.trim() === '') {
      // Campo vazio = voltar a seguir o padrão (quando permitido).
      setInvalid(false);
      if (allowClear) onChange('');
      else setText(value || resolvedHex);
    } else {
      setInvalid(true);
    }
  };

  return (
    <div className="flex items-center justify-between gap-1.5 bg-neutral-950 px-2 py-1 rounded-lg border border-neutral-800">
      <span className="text-[10px] text-neutral-300 truncate" title={title || label}>
        {label}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <input
          type="color"
          value={resolvedHex}
          onChange={(e) => {
            setInvalid(false);
            setText(e.target.value.toUpperCase());
            onChange(e.target.value.toUpperCase());
          }}
          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          title={title || `Alterar ${label}`}
        />
        <input
          type="text"
          value={text}
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          onChange={(e) => {
            const raw = e.target.value;
            setText(raw);
            // Aplica na hora quando o texto vira um hex válido (3 ou 6 dígitos).
            const normalized = normalizeHexColor(raw);
            if (normalized) {
              setInvalid(false);
              if (normalized !== value) onChange(normalized);
            } else {
              setInvalid(raw.trim() !== '');
            }
          }}
          onBlur={(e) => commitText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitText((e.target as HTMLInputElement).value);
              (e.target as HTMLInputElement).blur();
            }
          }}
          className={`w-[62px] px-1 py-0.5 rounded text-[10px] font-mono bg-neutral-900 border text-center focus:outline-none ${
            invalid
              ? 'border-red-500 text-red-300'
              : 'border-neutral-800 text-neutral-300 focus:border-amber-400'
          }`}
          title={invalid ? 'Hex inválido — use #RGB ou #RRGGBB (ex.: #FF6B35)' : 'Digite o código hex (ex.: #FF6B35)'}
          placeholder={resolvedHex}
        />
        {allowClear && value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="px-1 py-0.5 rounded bg-red-500/15 hover:bg-red-500/25 text-[9px] font-semibold text-red-300 border border-red-500/30 cursor-pointer transition"
            title="Voltar a seguir a cor padrão"
          >
            Padrão
          </button>
        ) : (
          !value && <span className="text-[9px] font-mono text-neutral-500">{emptyLabel}</span>
        )}
      </div>
    </div>
  );
}
