import { getExternalLinkProps } from "../../utils/links";

const variants = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  gold: "btn-gold",
  white: "btn-white",
  outline: "btn-outline",
};

export function Button({ href, children, variant = "primary", className = "", ...props }) {
  return (
    <a
      {...props}
      href={href}
      className={`btn ${variants[variant]} ${className}`}
      {...getExternalLinkProps(href)}
    >
      {children}
    </a>
  );
}
