import { screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { simulateReadableStream } from "ai";
import { MovieFinder } from "./MovieFinder.client";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { renderWithProviders } from "../../utils/renderWithProviders";

const scrollIntoViewMock = jest.fn();
window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

const server = setupServer(
    http.post('/api/completion', async ({ request }) => {
        const data = await request.clone().json();

        if (!data || typeof data !== "object" || !("prompt" in data) || typeof data.prompt !== "string") {
            return HttpResponse.json({ error: "Invalid prompt" }, { status: 400 });
        }

        const prompt = JSON.parse(data.prompt);

        const genreText = prompt.genre ? `${String(prompt.genre).toLowerCase()} movie` : 'movie';
        const hourText = prompt.hour ?? 'no length specified';

        const stream = simulateReadableStream({
            initialDelayInMs: 1,
            chunkDelayInMs: 5,
            chunks: [
                "This",
                " is a ",
                `${hourText} example ${genreText}. `,
            ],
        }).pipeThrough(new TextEncoderStream());

        return new HttpResponse(stream, {
            status: 200,
            headers: {
                'Content-Type': 'text/plain; charset=utf-8',
            },
        });
    }),
);

beforeAll(() => server.listen());

afterEach(() => {
    jest.clearAllMocks();
    server.resetHandlers();
});
afterAll(() => server.close());

const renderComponent = () => {
    return renderWithProviders(
        <MovieFinder />
    );
};

describe("MovieFinder", () => {
    it("renders correctly", () => {
        renderComponent();
        expect(screen.getByRole("button", { name: "Ask" })).toBeInTheDocument();
    });

    it("displays loading state when submitting", async () => {
        renderComponent();
        const submitButton = screen.getByRole("button", { name: "Ask" });
        fireEvent.click(submitButton);

        expect(screen.getByText("Loading...")).toBeInTheDocument();
    });

    it.each([
        ['genre to Romance', 'Select genre', 'Romance', 'This is a 2 hours example romance movie.'],
        ['genre to Mystery', 'Select genre', 'Mystery', 'This is a 2 hours example mystery movie.'],
        ['genre to Sci-Fi', 'Select genre', 'Sci-Fi', 'This is a 2 hours example sci-fi movie.'],
        ['length to 1 hour', 'Select length', '1 hour', 'This is a 1 hour example mystery movie.'],
        ['length to 2 hours', 'Select length', '2 hours', 'This is a 2 hours example mystery movie.'],
        ['length to 2 hours+', 'Select length', '2 hours+', 'This is a 2 hours+ example mystery movie.'],
    ])("displays results when changed %s", async (_, selectLabel, optionName, expectedText) => {
        renderComponent();

        const select = screen.getByRole("combobox", { name: selectLabel });
        expect(select).toBeInTheDocument();
        fireEvent.click(select);

        const option = screen.getByRole('option', { name: optionName });
        fireEvent.click(option);

        const submitButton = screen.getByRole("button", { name: "Ask" });
        fireEvent.click(submitButton);

        expect(await screen.findByText(expectedText)).toBeInTheDocument();
    });

    it("stops when user clicked 'Stop' button", async () => {
        server.use(
            http.post('/api/completion', async () => {
                await delay(5000);
                return HttpResponse.text("Late response");
            })
        );

        renderComponent();

        const askButton = screen.getByRole("button", { name: "Ask" });
        expect(screen.getByRole("button", { name: "Ask" })).toBeInTheDocument();

        fireEvent.click(askButton);

        expect(await screen.findByText("Loading...")).toBeInTheDocument();

        const stopButton = screen.getByRole("button", { name: "Stop" });
        fireEvent.click(stopButton);

        await waitFor(() => {
            expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
        });
    });

    it("displays an error message when the response body is empty", async () => {
        server.use(
            http.post('/api/completion', () => {
                return new HttpResponse(null, { status: 200 });
            })
        );

        renderComponent();

        const submitButton = screen.getByRole("button", { name: "Ask" });
        fireEvent.click(submitButton);

        const errorText = await screen.findByText("Sorry, something went wrong.");
        expect(errorText).toBeInTheDocument();
    });

    it("displays an error message when there's a rate-limit error", async () => {
        server.use(
            http.post('/api/completion', () => {
                return new HttpResponse("Rate limit exceeded", {
                    status: 429,
                });
            })
        );

        renderComponent();

        const submitButton = screen.getByRole("button", { name: "Ask" });
        fireEvent.click(submitButton);

        const errorText = await screen.findByText("You have reached the limit of requests.");
        expect(errorText).toBeInTheDocument();
    });

    it("displays error message on network error", async () => {
        server.use(
            http.post('/api/completion', () => {
                return HttpResponse.error()
            })
        );

        renderComponent();
        const submitButton = screen.getByRole("button", { name: "Ask" });
        fireEvent.click(submitButton);

        const errorText = await screen.findByText("Sorry, something went wrong.");
        expect(errorText).toBeInTheDocument();
    });
});
