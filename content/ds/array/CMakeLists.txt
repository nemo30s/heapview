add_library(hv_array examples/calls.cpp)
# Includes are repository-relative, such as "content/ds/array/impl.hpp".
target_include_directories(hv_array PUBLIC "${PROJECT_SOURCE_DIR}")
target_link_libraries(hv_array PUBLIC hv::trace hv::calls)

if(BUILD_TESTING AND NOT EMSCRIPTEN)
    add_executable(hv_array_tests tests/array_test.cpp)
    target_link_libraries(hv_array_tests PRIVATE hv_array Catch2::Catch2WithMain)
    # The snapshot test finds its file through a repository-relative source path.
    catch_discover_tests(hv_array_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
