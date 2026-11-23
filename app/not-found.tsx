import Link from "next/link";

export default function NotFound() {
  return (
    <section className="page-hero py-20 text-center">
      <div className="container-ms relative z-[1]">
        <h1 className="text-[34px] font-medium tracking-[-0.03em] text-ink md:text-[45px]">Page not found</h1>
        <p className="mx-auto mt-4 max-w-md text-body">That incident or page does not exist on the status site.</p>
        <Link prefetch={false} href="/" className="btn mt-8">
          Current status
        </Link>
      </div>
    </section>
  );
}
