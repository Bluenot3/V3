import React from 'react';

const PROJECT_REVIEW_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSc7osJ5b9VwpKE2jWQQFHUhAAtPJjIcROiokeUzLittC6Qvgg/viewform';

export default function ProjectSubmission() {
    return (
        <div className="my-8 rounded-3xl border border-cyan-200/20 bg-slate-900 p-5 text-slate-100 sm:p-7">
            <h3 className="font-outfit text-2xl font-bold">Submit Your Build</h3>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
                Deploy your Gradio app to Hugging Face Spaces and open the live URL to test it. Submit the link through the project review form and keep its confirmation.
            </p>
            <a href={PROJECT_REVIEW_FORM} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-cyan-200 px-4 text-sm font-bold text-slate-950 hover:bg-cyan-100">
                Open project review form
            </a>
            <p className="mt-3 text-xs leading-5 text-slate-400">The form handles submission confirmation. The course records your activity review.</p>
        </div>
    );
}
