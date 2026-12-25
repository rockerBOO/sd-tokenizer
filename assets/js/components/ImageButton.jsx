export function ImageButton({ disabled, onClick }) {
	return (
		<button
			type="button"
			className="icon-button"
			title="Download image"
			aria-label="Download image"
			disabled={disabled}
			onClick={onClick}
		>
			<svg
				viewBox="0 0 24 24"
				width="22"
				height="22"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
			>
				<rect x="3" y="4" width="18" height="16" rx="2" />
				<circle cx="8.5" cy="9.5" r="1.5" />
				<path d="m4 18 5-5 3.5 3.5L16 13l5 5" />
			</svg>
		</button>
	);
}
