import * as React from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { EditorView, Decoration, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { RangeSetBuilder } from '@codemirror/state';
import { cn } from '@/lib/cn';

const commentDeco = Decoration.line({ attributes: { style: 'color: #8C84C9' } });
const exceptionDeco = Decoration.line({ attributes: { style: 'color: #7FD8B5' } });
const ruleDeco = Decoration.line({ attributes: { style: 'color: #CFC8FF' } });

function buildFilterDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = view.state.doc.lineAt(pos);
      const trimmed = line.text.trim();
      if (trimmed.startsWith('!') || trimmed.startsWith('[Adblock')) {
        builder.add(line.from, line.from, commentDeco);
      } else if (trimmed.startsWith('@@')) {
        builder.add(line.from, line.from, exceptionDeco);
      } else {
        builder.add(line.from, line.from, ruleDeco);
      }
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

const filterHighlightPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildFilterDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildFilterDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

const omniblockEditorTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#14102E',
      color: '#CFC8FF',
      fontSize: '11px',
      fontFamily: 'ui-monospace, Consolas, monospace',
      height: '100%',
    },
    '.cm-scroller': {
      overflow: 'auto',
      padding: '10px 0',
      lineHeight: '1.7',
      fontFamily: 'ui-monospace, Consolas, monospace',
    },
    '.cm-content': {
      padding: '0 14px 0 0',
      caretColor: '#FFFFFF',
    },
    '.cm-line': {
      padding: '0 0 0 8px',
    },
    '.cm-gutters': {
      backgroundColor: '#14102E',
      color: '#6B6B9A',
      border: 'none',
      paddingLeft: '8px',
      userSelect: 'none',
    },
    '.cm-gutterElement': {
      padding: '0 4px 0 0',
      minWidth: '20px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255,255,255,0.04)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'transparent',
      color: '#CFC8FF',
    },
    '&.cm-focused': {
      outline: 'none',
    },
  },
  { dark: true },
);

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  readOnly?: boolean;
  ariaLabel?: string;
}

export function CodeEditor({
  value,
  onChange,
  className,
  readOnly = false,
  ariaLabel,
}: CodeEditorProps) {
  const extensions = React.useMemo(
    () => [filterHighlightPlugin],
    [],
  );

  return (
    <div
      className={cn(
        'relative flex-1 min-h-0 overflow-hidden rounded-[14px] bg-[#14102E]',
        className,
      )}
    >
      <CodeMirror
        value={value}
        onChange={onChange}
        theme={omniblockEditorTheme}
        extensions={extensions}
        readOnly={readOnly}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLine: !readOnly,
          highlightActiveLineGutter: !readOnly,
          foldGutter: false,
          dropCursor: false,
          allowMultipleSelections: false,
          indentOnInput: false,
          bracketMatching: false,
          autocompletion: false,
        }}
        aria-label={ariaLabel}
        height="100%"
        className="h-full"
      />
    </div>
  );
}
